/**
 * TASK DEAL — Pruebas de integración: objetivos, recompensas, logros y RLS
 * ----------------------------------------------------------------------------
 * Cubre QA-06/07/08/09/10/11/13/17 del PRD y las pruebas económicas:
 * asignar más de lo disponible, retiro parcial, canje doble con el mismo
 * saldo, cantidades negativas y aislamiento entre usuarios.
 */
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { startTestDb, expectPgError, type TestDb } from './setup'

let db: TestDb
let user: string
let other: string
let client: any
let otherClient: any

beforeAll(async () => {
  db = await startTestDb(5436)
  user = await db.createUser('metas@test.local', 'estratega')
  other = await db.createUser('intruso@test.local', 'intruso')
  client = await db.asUser(user)
  otherClient = await db.asUser(other)
}, 120_000)

afterAll(async () => {
  await db.stop()
})

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
async function earnCr(total: number) {
  // completa contratos 'epic' (150 CR + 75 de bonus = 225) hasta superar total
  let earned = 0
  while (earned < total) {
    const res = await client.query(
      `insert into public.contracts (user_id, title, difficulty, deadline_at)
       values ($1, 'Ingreso épico', 'epic', now() + interval '10 days') returning id`,
      [user],
    )
    await client.query('select public.accept_contract($1)', [res.rows[0].id])
    const done = await client.query(
      'select public.complete_contract($1, gen_random_uuid()) as result',
      [res.rows[0].id],
    )
    earned += done.rows[0].result.cr_awarded
  }
}

async function wallet() {
  const res = await client.query(
    'select available_cr, allocated_cr from public.wallets where user_id = $1',
    [user],
  )
  return res.rows[0]
}

// ----------------------------------------------------------------------------
// Objetivos y asignaciones (FR-04, QA-06/07/08)
// ----------------------------------------------------------------------------
describe('objetivos', () => {
  beforeAll(async () => {
    await earnCr(300)
  })

  it('crea un objetivo y asigna créditos disponibles', async () => {
    const goal = await client.query(
      `insert into public.goals (user_id, title, target_cr, priority)
       values ($1, 'Ordenador nuevo', 200, 'high') returning id`,
      [user],
    )
    const goalId = goal.rows[0].id

    const before = await wallet()
    const res = await client.query(
      'select public.allocate_to_goal($1, $2, gen_random_uuid()) as result',
      [goalId, 100],
    )
    expect(res.rows[0].result.ok).toBe(true)
    expect(res.rows[0].result.allocated_cr).toBe(100)

    const after = await wallet()
    expect(after.available_cr).toBe(before.available_cr - 100) // QA-07
    expect(after.allocated_cr).toBe(before.allocated_cr + 100)
  })

  it('asignar más de lo disponible se rechaza sin efectos (QA económico)', async () => {
    const w = await wallet()
    const gid = await goalId('Ordenador nuevo')
    await expectPgError(
      () =>
        client.query('select public.allocate_to_goal($1, $2, gen_random_uuid())', [
          gid,
          w.available_cr + 1,
        ]),
      'ERR_INSUFFICIENT_FUNDS',
    )
    const after = await wallet()
    expect(after.available_cr).toBe(w.available_cr)
  })

  it('rechaza cantidades negativas o cero', async () => {
    const id = await goalId('Ordenador nuevo')
    await expectPgError(
      () => client.query('select public.allocate_to_goal($1, -50, gen_random_uuid())', [id]),
      'ERR_INVALID_AMOUNT',
    )
    await expectPgError(
      () => client.query('select public.allocate_to_goal($1, 0, gen_random_uuid())', [id]),
      'ERR_INVALID_AMOUNT',
    )
  })

  it('permite retiros parciales que vuelven al saldo disponible (QA-08)', async () => {
    const id = await goalId('Ordenador nuevo')
    const before = await wallet()
    await client.query('select public.release_from_goal($1, 40, gen_random_uuid())', [id])
    const after = await wallet()
    expect(after.available_cr).toBe(before.available_cr + 40)
    expect(after.allocated_cr).toBe(before.allocated_cr - 40)

    // retirar más de lo asignado activo → rechazado
    await expectPgError(
      () => client.query('select public.release_from_goal($1, 1000, gen_random_uuid())', [id]),
      'ERR_INSUFFICIENT_ACTIVE_ALLOCATION',
    )
  })

  it('completa el objetivo al alcanzar el crédito meta (y logro Visionario)', async () => {
    const goal = await client.query(
      `insert into public.goals (user_id, title, target_cr)
       values ($1, 'Viaje corto', 50) returning id`,
      [user],
    )
    const id = goal.rows[0].id
    await client.query('select public.allocate_to_goal($1, 50, gen_random_uuid())', [id])

    const res = await client.query('select status from public.goals where id = $1', [id])
    expect(res.rows[0].status).toBe('completed')

    const notif = await client.query(
      "select count(*)::int as n from public.notifications where type = 'goal_completed' and reference_id = $1",
      [id],
    )
    expect(notif.rows[0].n).toBe(1)

    const visionary = await client.query(
      `select count(*)::int as n from public.user_achievements ua
       join public.achievements a on a.id = ua.achievement_id
       where ua.user_id = $1 and a.code = 'visionary'`,
      [user],
    )
    expect(visionary.rows[0].n).toBe(1)

    // un objetivo completado no admite más asignaciones ni retiros
    await expectPgError(
      () => client.query('select public.allocate_to_goal($1, 10, gen_random_uuid())', [id]),
      'ERR_GOAL_NOT_ACTIVE',
    )
  })
})

async function goalId(title: string): Promise<string> {
  const res = await client.query(
    'select id from public.goals where user_id = $1 and title = $2',
    [user, title],
  )
  return res.rows[0].id
}

// ----------------------------------------------------------------------------
// Recompensas y canjes (FR-07, QA-09/10/11)
// ----------------------------------------------------------------------------
describe('recompensas', () => {
  it('crea, canjea con saldo suficiente y descuenta', async () => {
    const reward = await client.query(
      `insert into public.rewards (user_id, title, type, cost_cr)
       values ($1, 'Noche de cine', 'entertainment', 60) returning id`,
      [user],
    )
    const id = reward.rows[0].id
    const before = await wallet()

    const res = await client.query(
      'select public.redeem_reward($1, gen_random_uuid()) as result',
      [id],
    )
    expect(res.rows[0].result.ok).toBe(true)

    const after = await wallet()
    expect(after.available_cr).toBe(before.available_cr - 60) // QA-10

    const redemption = await client.query(
      'select reward_title_snapshot, amount_cr from public.redemptions where reward_id = $1',
      [id],
    )
    expect(redemption.rows[0].reward_title_snapshot).toBe('Noche de cine')

    const status = await client.query('select status from public.rewards where id = $1', [id])
    expect(status.rows[0].status).toBe('redeemed')
  })

  it('saldo insuficiente → operación rechazada sin efectos (QA-11)', async () => {
    const w = await wallet()
    const reward = await client.query(
      `insert into public.rewards (user_id, title, cost_cr)
       values ($1, 'Carísimo', $2) returning id`,
      [user, w.available_cr + 1],
    )
    await expectPgError(
      () => client.query('select public.redeem_reward($1, gen_random_uuid())', [reward.rows[0].id]),
      'ERR_INSUFFICIENT_FUNDS',
    )
    const after = await wallet()
    expect(after.available_cr).toBe(w.available_cr)
  })

  it('canje doble simultáneo → un solo cobro (QA económico)', async () => {
    await earnCr(300)
    const reward = await client.query(
      `insert into public.rewards (user_id, title, cost_cr)
       values ($1, 'Canje concurrente', 30) returning id`,
      [user],
    )
    const before = await wallet()
    const calls = await Promise.allSettled([
      client.query('select public.redeem_reward($1, gen_random_uuid())', [reward.rows[0].id]),
      client.query('select public.redeem_reward($1, gen_random_uuid())', [reward.rows[0].id]),
    ])
    const ok = calls.filter((c) => c.status === 'fulfilled')
    expect(ok.length).toBe(1)
    const after = await wallet()
    expect(after.available_cr).toBe(before.available_cr - 30) // un solo descuento
  })

  it('no permite eliminar una recompensa canjeadа', async () => {
    const res = await client.query(
      `select id from public.rewards where user_id = $1 and title = 'Canje concurrente'`,
      [user],
    )
    await expectPgError(
      () => client.query('delete from public.rewards where id = $1', [res.rows[0].id]),
      'ERR_REWARD_REDEEMED',
    )
  })

  it('asignación y canje conviven: el crédito asignado no está disponible', async () => {
    // reservar casi todo el saldo en un objetivo
    const goal = await client.query(
      `insert into public.goals (user_id, title, target_cr)
       values ($1, 'Fondo grande', 99999) returning id`,
      [user],
    )
    const w = await wallet()
    await client.query('select public.allocate_to_goal($1, $2, gen_random_uuid())', [
      goal.rows[0].id,
      w.available_cr,
    ])
    const emptied = await wallet()
    expect(emptied.available_cr).toBe(0)
    expect(emptied.allocated_cr).toBe(w.allocated_cr + w.available_cr) // patrimonio intacto

    const reward = await client.query(
      `insert into public.rewards (user_id, title, cost_cr)
       values ($1, 'Inalcanzable ahora', 10) returning id`,
      [user],
    )
    await expectPgError(
      () => client.query('select public.redeem_reward($1, gen_random_uuid())', [reward.rows[0].id]),
      'ERR_INSUFFICIENT_FUNDS',
    )
  })
})

// ----------------------------------------------------------------------------
// Logros (FR-08)
// ----------------------------------------------------------------------------
describe('logros', () => {
  it('desbloquea Primer acuerdo, Primer capital y Primer objetivo una sola vez', async () => {
    const codes = await client.query(
      `select a.code from public.user_achievements ua
       join public.achievements a on a.id = ua.achievement_id
       where ua.user_id = $1`,
      [user],
    )
    const unlocked = codes.rows.map((r: any) => r.code)
    expect(unlocked).toContain('first_contract')
    expect(unlocked).toContain('first_credits')
    expect(unlocked).toContain('first_goal')

    // otorgamiento único
    const again = await db.superuser.query('select public.check_achievements($1)', [user])
    expect(again.rows[0].check_achievements).not.toContain('first_contract')
  })
})

// ----------------------------------------------------------------------------
// Aislamiento entre usuarios (QA-13)
// ----------------------------------------------------------------------------
describe('aislamiento de datos (RLS)', () => {
  it('un usuario no puede leer ni tocar datos de otro', async () => {
    const mine = await client.query('select id from public.contracts where user_id = $1 limit 1', [user])
    const contractId = mine.rows[0].id

    const visible = await otherClient.query(
      'select count(*)::int as n from public.contracts where id = $1',
      [contractId],
    )
    expect(visible.rows[0].n).toBe(0)

    const wallets = await otherClient.query(
      'select count(*)::int as n from public.wallets where user_id = $1',
      [user],
    )
    expect(wallets.rows[0].n).toBe(0)

    await expectPgError(
      () => otherClient.query('select public.complete_contract($1, gen_random_uuid())', [contractId]),
      'ERR_CONTRACT_NOT_FOUND',
    )

    const gid = await goalId('Ordenador nuevo')
    await expectPgError(
      () =>
        otherClient.query(
          'select public.allocate_to_goal($1, 10, gen_random_uuid())',
          [gid],
        ),
      'ERR_GOAL_NOT_FOUND',
    )

    const rewardRes = await client.query(
      `select id from public.rewards where user_id = $1 limit 1`,
      [user],
    )
    await expectPgError(
      () =>
        otherClient.query(
          'select public.redeem_reward($1, gen_random_uuid())',
          [rewardRes.rows[0].id],
        ),
      'ERR_REWARD_NOT_FOUND',
    )
  })

  it('la configuración económica global es legible pero no modificable', async () => {
    const settings = await client.query('select settings from public.economy_settings')
    expect(settings.rows[0].settings.difficultyRewards.epic.xp).toBe(300)
    // RLS sin política UPDATE: el UPDATE afecta a 0 filas (bloqueo silencioso).
    const upd = await client.query("update public.economy_settings set settings = '{}'::jsonb")
    expect(upd.rowCount).toBe(0)
    const after = await client.query('select settings from public.economy_settings')
    expect(after.rows[0].settings.difficultyRewards.epic.xp).toBe(300) // sigue intacta
  })
})
