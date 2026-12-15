/**
 * TASK DEAL — Pruebas de integración: contratos y economía central
 * ----------------------------------------------------------------------------
 * Cubre QA-03/04/05/12/14/15/16 del PRD y las pruebas de integridad
 * económica: doble finalización simultánea, reintento tras error de red
 * (idempotencia), bonificación anticipada, hitos y presupuesto, manipulación
 * directa del cliente y aislamiento de datos.
 */
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { startTestDb, expectPgError, type TestDb } from './setup'

let db: TestDb
let user: string
let client: any

beforeAll(async () => {
  db = await startTestDb(5435)
  user = await db.createUser('economia@test.local', 'economista')
  client = await db.asUser(user)
}, 120_000)

afterAll(async () => {
  await db.stop()
})

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
async function createContract(overrides: Record<string, unknown> = {}): Promise<string> {
  const res = await client.query(
    `insert into public.contracts (user_id, title, difficulty, deadline_at)
     values ($1, $2, $3, now() + interval '10 days') returning id`,
    [user, overrides.title ?? 'Contrato de prueba', overrides.difficulty ?? 'normal'],
  )
  return res.rows[0].id
}

async function createAcceptedContract(
  difficulty = 'normal',
  windowStartOffset = '0 seconds',
): Promise<string> {
  const id = await createContract({ difficulty })
  await client.query('select public.accept_contract($1)', [id])
  if (windowStartOffset !== '0 seconds') {
    // desplazar la ventana congelada para probar tramos de bonificación
    await db.superuser.query(
      `update public.contracts
         set accepted_at = now() - $2::interval
       where id = $1`,
      [id, windowStartOffset],
    )
  }
  return id
}

async function wallet() {
  const res = await client.query(
    'select available_cr, allocated_cr from public.wallets where user_id = $1',
    [user],
  )
  return res.rows[0]
}

async function profile() {
  const res = await client.query(
    'select xp_total, level from public.profiles where id = $1',
    [user],
  )
  return res.rows[0]
}

// ----------------------------------------------------------------------------
// Creación y aceptación
// ----------------------------------------------------------------------------
describe('creación y aceptación de contratos', () => {
  it('crea un borrador con recompensas base calculadas por el servidor', async () => {
    const id = await createContract({ difficulty: 'epic' })
    const res = await client.query('select * from public.contracts where id = $1', [id])
    const row = res.rows[0]
    expect(row.status).toBe('draft')
    expect(row.base_xp).toBe(300) // configuración del servidor, nunca del cliente
    expect(row.base_cr).toBe(150)
    expect(row.accepted_at).toBeNull()
  })

  it('ignora valores económicos manipulados desde el cliente', async () => {
    const res = await client.query(
      `insert into public.contracts (user_id, title, difficulty, base_xp, base_cr, deadline_at)
       values ($1, 'Intento de trampa', 'easy', 99999, 99999, now() + interval '5 days')
       returning base_xp, base_cr`,
      [user],
    )
    expect(res.rows[0].base_xp).toBe(20)
    expect(res.rows[0].base_cr).toBe(10)
  })

  it('acepta un borrador y congela la ventana de evaluación', async () => {
    const id = await createContract()
    await client.query('select public.accept_contract($1)', [id])
    const res = await client.query(
      'select status, accepted_at, accepted_deadline_at from public.contracts where id = $1',
      [id],
    )
    expect(res.rows[0].status).toBe('available')
    expect(res.rows[0].accepted_at).not.toBeNull()
    expect(res.rows[0].accepted_deadline_at).not.toBeNull()
  })

  it('rechaza aceptar dos veces y aceptar sin fecha límite futura', async () => {
    const id = await createContract()
    await client.query('select public.accept_contract($1)', [id])
    await expectPgError(() => client.query('select public.accept_contract($1)', [id]), 'ERR_CONTRACT_NOT_ACCEPTABLE')

    const noDeadline = await client.query(
      `insert into public.contracts (user_id, title, difficulty)
       values ($1, 'Sin límite', 'normal') returning id`,
      [user],
    )
    await expectPgError(
      () => client.query('select public.accept_contract($1)', [noDeadline.rows[0].id]),
      'ERR_CONTRACT_NOT_ACCEPTABLE',
    )
  })
})

// ----------------------------------------------------------------------------
// Finalización y economía (QA-04, QA-05, QA-16)
// ----------------------------------------------------------------------------
describe('finalización de contratos', () => {
  it('paga XP y CR exactamente una vez (QA-04, QA-05)', async () => {
    const id = await createAcceptedContract('normal')
    const before = await wallet()
    const beforeProfile = await profile()

    const result = await client.query(
      'select public.complete_contract($1, gen_random_uuid()) as result',
      [id],
    )
    const payload = result.rows[0].result
    expect(payload.ok).toBe(true)
    expect(payload.xp_awarded).toBe(50)
    expect(payload.cr_base).toBe(25)
    // completado inmediatamente: ratio ~1 → multiplicador 1.5 → bonus floor(25*0.5)
    expect(payload.bonus_cr).toBe(12)
    expect(payload.cr_awarded).toBe(37)

    const after = await wallet()
    expect(after.available_cr - before.available_cr).toBe(37)
    const afterProfile = await profile()
    expect(afterProfile.xp_total - beforeProfile.xp_total).toBe(50)

    // libro mayor + historial xp + snapshot de finalización
    const txs = await client.query(
      "select type, amount_cr from public.transactions where reference_type = 'contract' and reference_id = $1 order by type",
      [id],
    )
    expect(txs.rows.map((r: any) => [r.type, r.amount_cr])).toEqual([
      ['contract_reward', 25],
      ['early_bonus', 12],
    ])
    const xp = await client.query('select count(*)::int as n from public.xp_events')
    expect(xp.rows[0].n).toBeGreaterThan(0)

    // segunda finalización con otra clave → rechazada, sin doble pago
    await expectPgError(
      () => client.query('select public.complete_contract($1, gen_random_uuid())', [id]),
      'ERR_CONTRACT_ALREADY_COMPLETED',
    )
    const unchanged = await wallet()
    expect(unchanged.available_cr).toBe(after.available_cr)
  })

  it('misma clave de idempotencia → repite el resultado sin pagar dos veces', async () => {
    const id = await createAcceptedContract('easy')
    const key = '11111111-1111-4111-8111-111111111111'
    const first = await client.query('select public.complete_contract($1, $2) as result', [id, key])
    const before = await wallet()

    const second = await client.query('select public.complete_contract($1, $2) as result', [id, key])
    expect(second.rows[0].result).toEqual(first.rows[0].result)

    const after = await wallet()
    expect(after.available_cr).toBe(before.available_cr)
  })

  it('dos finalizaciones simultáneas → una sola recompensa (QA-16)', async () => {
    const id = await createAcceptedContract('hard')
    const before = await wallet()

    const calls = await Promise.allSettled([
      client.query('select public.complete_contract($1, gen_random_uuid())', [id]),
      client.query('select public.complete_contract($1, gen_random_uuid())', [id]),
    ])

    const ok = calls.filter((c) => c.status === 'fulfilled')
    const failed = calls.filter((c) => c.status === 'rejected')
    expect(ok.length).toBe(1)
    expect(failed.length).toBe(1)

    const after = await wallet()
    expect(after.available_cr - before.available_cr).toBe(50 + 25) // hard: 50 CR + bonus 25
  })

  it('rechaza finalizar con hitos pendientes y tras vencer', async () => {
    const id = await createAcceptedContract('normal')
    await client.query(
      `insert into public.milestones (user_id, contract_id, title, reward_xp, reward_cr)
       values ($1, $2, 'Hito 1', 10, 5)`,
      [user, id],
    )
    await expectPgError(
      () => client.query('select public.complete_contract($1, gen_random_uuid())', [id]),
      'ERR_MILESTONES_PENDING',
    )

    const expiredId = await createAcceptedContract('normal')
    await db.superuser.query(
      `update public.contracts set deadline_at = now() - interval '1 day', accepted_at = now() - interval '2 days', accepted_deadline_at = now() - interval '1 day' where id = $1`,
      [expiredId],
    )
    await expectPgError(
      () => client.query('select public.complete_contract($1, gen_random_uuid())', [expiredId]),
      'ERR_CONTRACT_EXPIRED',
    )
  })
})

// ----------------------------------------------------------------------------
// Bonificación anticipada (QA-15, sección 6.2)
// ----------------------------------------------------------------------------
describe('bonificación anticipada', () => {
  const cases = [
    { offset: '0 seconds', ratio: '~1.0', expectedBonus: (cr: number) => Math.floor(cr * 0.5) },
    // ratio real = 10/(10+offset): 15d → 0.4 (tramo 1.3×); 95d → ~0.095 (sin bonus)
    { offset: '15 days', ratio: '0.4', expectedBonus: (cr: number) => Math.floor(cr * 0.3) },
    { offset: '95 days', ratio: '~0.095', expectedBonus: () => 0 },
  ]

  for (const c of cases) {
    it(`calcula la bonificación según tiempo ahorrado (ratio ${c.ratio})`, async () => {
      const id = await createAcceptedContract('normal', c.offset) // ventana de 20 días
      const result = await client.query(
        'select public.complete_contract($1, gen_random_uuid()) as result',
        [id],
      )
      expect(result.rows[0].result.bonus_cr).toBe(c.expectedBonus(25))
    })
  }
})

// ----------------------------------------------------------------------------
// Hitos (FR-03)
// ----------------------------------------------------------------------------
describe('hitos', () => {
  it('paga recompensas parciales y respeta el presupuesto', async () => {
    const id = await createAcceptedContract('normal') // 50 XP / 25 CR
    const milestones: any[] = []
    for (let i = 1; i <= 4; i++) {
      const res = await client.query(
        `insert into public.milestones (user_id, contract_id, title, reward_xp, reward_cr, position)
         values ($1, $2, $3, 10, 5, $4) returning id`,
        [user, id, `Hito ${i}`, i],
      )
      milestones.push(res.rows[0].id)
    }

    // el quinto hito excedería el presupuesto (10*5 > 50)
    await expectPgError(
      () =>
        client.query(
          `insert into public.milestones (user_id, contract_id, title, reward_xp, reward_cr)
           values ($1, $2, 'Excesivo', 11, 5)`,
          [user, id],
        ),
      'ERR_MILESTONE_BUDGET_EXCEEDED',
    )

    const before = await wallet()
    const r1 = await client.query('select public.complete_milestone($1, gen_random_uuid()) as result', [milestones[0]])
    expect(r1.rows[0].result.xp_awarded).toBe(10)
    expect(r1.rows[0].result.cr_awarded).toBe(5)

    const after = await wallet()
    expect(after.available_cr - before.available_cr).toBe(5)

    // hito completado no puede reabrirse ni cambiarse desde el cliente
    await expectPgError(
      () => client.query(`update public.milestones set status = 'pending' where id = $1`, [milestones[0]]),
      'ERR_MILESTONE_COMPLETED',
    )
    await expectPgError(
      () => client.query(`update public.milestones set status = 'completed' where id = $1`, [milestones[1]]),
      'ERR_MILESTONE_COMPLETE_VIA_RPC',
    )

    // completar los restantes y luego el contrato paga SOLO el remanente
    for (const m of milestones.slice(1)) {
      await client.query('select public.complete_milestone($1, gen_random_uuid())', [m])
    }
    const w = await wallet()
    const result = await client.query(
      'select public.complete_contract($1, gen_random_uuid()) as result',
      [id],
    )
    expect(result.rows[0].result.xp_awarded).toBe(50 - 40) // resto del presupuesto
    expect(result.rows[0].result.cr_base).toBe(25 - 20)
    const w2 = await wallet()
    expect(w2.available_cr - w.available_cr).toBe(5 + 2) // 5 restantes + bonus 50 % de 5
  })

  it('bloquea hitos de contratos ajenos (RLS + verificación de propiedad)', async () => {
    const other = await db.createUser('otro@test.local', 'otro')
    const otherClient = await db.asUser(other)
    const otherContract = await otherClient.query(
      `insert into public.contracts (user_id, title, difficulty, deadline_at)
       values ($1, 'Contrato ajeno', 'normal', now() + interval '5 days') returning id`,
      [other],
    )
    await expectPgError(
      () =>
        client.query(
          `insert into public.milestones (user_id, contract_id, title)
           values ($1, $2, 'Intruso')`,
          [user, otherContract.rows[0].id],
        ),
      'row-level security',
    )
  })
})

// ----------------------------------------------------------------------------
// Niveles y rangos (QA-12, FR-06)
// ----------------------------------------------------------------------------
describe('progresión de nivel', () => {
  it('sube de nivel según la fórmula configurable y conserva el XP', async () => {
    const before = await profile()
    // 3 contratos épico = 900 XP en total (300 cada uno)
    for (let i = 0; i < 3; i++) {
      await client.query('select public.complete_contract($1, gen_random_uuid())', [
        await createAcceptedContract('epic'),
      ])
    }
    const after = await profile()
    expect(after.xp_total - before.xp_total).toBe(900)
    // El nivel debe ser exactamente level_from_xp(xp_total): la proyección es
    // consistente con la fórmula del seed, sin importar el XP previo acumulado.
    const lvl = await db.superuser.query('select public.level_from_xp($1) as level', [after.xp_total])
    expect(after.level).toBe(lvl.rows[0].level)
    expect(after.level).toBeGreaterThanOrEqual(before.level) // nunca baja
    expect(after.xp_total).toBe(before.xp_total + 900) // el XP no se pierde al subir

    const notifications = await client.query(
      "select count(*)::int as n from public.notifications where type = 'level_up'",
    )
    expect(notifications.rows[0].n).toBeGreaterThan(0)
  })
})

// ----------------------------------------------------------------------------
// Auditoría y estados
// ----------------------------------------------------------------------------
describe('auditoría y estados', () => {
  it('registra cambios de contratos aceptados (FR-02)', async () => {
    const id = await createAcceptedContract('normal')
    await client.query('update public.contracts set title = $1 where id = $2', [
      'Título nuevo',
      id,
    ])
    const changes = await client.query(
      'select changes from public.contract_changes where contract_id = $1',
      [id],
    )
    expect(changes.rows).toHaveLength(1)
    expect(changes.rows[0].changes.title.old).toBe('Contrato de prueba')
    expect(changes.rows[0].changes.title.new).toBe('Título nuevo')
  })

  it('un contrato cancelado no otorga recompensas', async () => {
    const id = await createAcceptedContract('normal')
    const before = await wallet()
    await client.query('select public.cancel_contract($1, $2)', [id, 'sin tiempo'])
    const after = await wallet()
    expect(after.available_cr).toBe(before.available_cr)
    await expectPgError(
      () => client.query('select public.complete_contract($1, gen_random_uuid())', [id]),
      'ERR_INVALID_STATUS',
    )
  })

  it('marca contratos vencidos y permite reprogramarlos sin perder historial (QA-14)', async () => {
    const id = await createAcceptedContract('normal')
    await db.superuser.query(
      `update public.contracts set deadline_at = now() - interval '1 day', accepted_at = now() - interval '2 days', accepted_deadline_at = now() - interval '1 day' where id = $1`,
      [id],
    )
    await client.query('select public.mark_expired_contracts()')
    let res = await client.query('select status from public.contracts where id = $1', [id])
    expect(res.rows[0].status).toBe('expired')

    await client.query(
      "select public.reschedule_contract($1, now() + interval '7 days', 'nueva fecha')",
      [id],
    )
    res = await client.query(
      'select status, deadline_at, accepted_at from public.contracts where id = $1',
      [id],
    )
    expect(res.rows[0].status).toBe('available')
    expect(res.rows[0].deadline_at).not.toBeNull()
    // ventana nueva e independiente → se puede completar y cobrar
    const done = await client.query(
      'select public.complete_contract($1, gen_random_uuid()) as result',
      [id],
    )
    expect(done.rows[0].result.ok).toBe(true)
  })

  it('el cliente no puede cambiar estados ni XP directamente', async () => {
    const id = await createAcceptedContract('normal')
    await expectPgError(
      () => client.query(`update public.contracts set status = 'completed' where id = $1`, [id]),
      'ERR_STATUS_VIA_RPC',
    )
    await expectPgError(
      () => client.query('update public.profiles set xp_total = 99999 where id = $1', [user]),
      'ERR_PROTECTED_FIELD',
    )
    await expectPgError(
      () =>
        client.query(
          `insert into public.transactions (user_id, wallet_id, type, amount_cr, available_after, allocated_after)
           select $1, id, 'contract_reward', 1000, 1000, 0 from public.wallets where user_id = $1`,
          [user],
        ),
      'row-level security',
    )
  })
})

// ----------------------------------------------------------------------------
// Reconciliación (sección 7.2)
// ----------------------------------------------------------------------------
describe('reconciliación de billetera', () => {
  it('el libro mayor coincide con el saldo almacenado', async () => {
    const res = await client.query('select public.reconcile_wallet() as result')
    expect(res.rows[0].result.consistent).toBe(true)
  })
})
