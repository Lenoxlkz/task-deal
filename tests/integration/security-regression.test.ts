/**
 * TASK DEAL — Pruebas de regresión de seguridad (auditoría)
 * ----------------------------------------------------------------------------
 * Cubre los cuatro hallazgos de la revisión de seguridad de la migración 0003:
 *
 *  REG-01  td.system_op NULL-bypass: con la GUC sin definir, los guards deben
 *          BLOQUEAR (antes, NULL <> 'true' → NULL → el IF no se ejecutaba y el
 *          cambio protegido pasaba).
 *  REG-02  base_xp/base_cr inmutables: el trigger de recompensas cubre también
 *          escrituras directas de esos campos, no solo cambios de difficulty.
 *  REG-03  helpers internos no invocables como RPC por roles de cliente
 *          (apply_wallet_tx, notify_user, check_achievements, level_from_xp…).
 *  REG-04  presupuesto de hitos: dos hitos concurrentes que juntos exceden el
 *          presupuesto no pueden colarse (serialización por lock del contrato).
 */
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { startTestDb, expectPgError, type TestDb } from './setup'

let db: TestDb
let user: string
let client: any

beforeAll(async () => {
  db = await startTestDb(5437)
  user = await db.createUser('audit@test.local', 'auditor')
  client = await db.asUser(user)
}, 120_000)

afterAll(async () => {
  await db.stop()
})

// ----------------------------------------------------------------------------
// REG-01: NULL-bypass de td.system_op
// ----------------------------------------------------------------------------
describe('REG-01 guards con td.system_op indefinida bloquean de todos modos', () => {
  it('no permite cambiar el estado de un contrato directamente (NULL ≠ bypass)', async () => {
    const res = await client.query(
      `insert into public.contracts (user_id, title, difficulty, deadline_at)
       values ($1, 'Contrato audit', 'normal', now() + interval '10 days') returning id`,
      [user],
    )
    const id = res.rows[0].id

    // La GUC nunca se definió en esta conexión: el guard debe lanzar.
    // Antes del fix: NULL <> 'true' → NULL → IF no ejecutado → UPDATE pasaba.
    await expectPgError(
      () => client.query(`update public.contracts set status = 'completed' where id = $1`, [id]),
      'ERR_STATUS_VIA_RPC',
    )
    const status = await client.query(`select status from public.contracts where id = $1`, [id])
    expect(status.rows[0].status).toBe('draft')
  })

  it('no permite inflar xp_total del perfil directamente', async () => {
    await expectPgError(
      () => client.query(`update public.profiles set xp_total = 999999 where id = $1`, [user]),
      'ERR_PROTECTED_FIELD',
    )
    const p = await client.query(`select xp_total from public.profiles where id = $1`, [user])
    expect(p.rows[0].xp_total).toBe(0)
  })

  it('no permite marcar un hito como completado sin RPC (OR compuesto con NULL)', async () => {
    const c = await client.query(
      `insert into public.contracts (user_id, title, difficulty, deadline_at)
       values ($1, 'Contrato hitos audit', 'normal', now() + interval '10 days') returning id`,
      [user],
    )
    const m = await client.query(
      `insert into public.milestones (user_id, contract_id, title, reward_xp, reward_cr)
       values ($1, $2, 'Hito audit', 10, 5) returning id`,
      [user, c.rows[0].id],
    )
    // completed_at válido del cliente: antes NULL OR true = true → NO bloqueaba.
    await expectPgError(
      () =>
        client.query(
          `update public.milestones set status = 'completed', completed_at = now() where id = $1`,
          [m.rows[0].id],
        ),
      'ERR_MILESTONE_COMPLETE_VIA_RPC',
    )
  })

  it('no permite editar campos inmutables de notificaciones', async () => {
    await db.superuser.query(
      `insert into public.notifications (user_id, type, title, body)
       values ($1, 'level_up', 'Nivel 2', 'prueba')`,
      [user],
    )
    const n = await client.query(
      `select id from public.notifications where user_id = $1 limit 1`,
      [user],
    )
    await expectPgError(
      () =>
        client.query(
          `update public.notifications set title = 'hackeado' where id = $1`,
          [n.rows[0].id],
        ),
      'ERR_NOTIFICATION_IMMUTABLE',
    )
  })
})

// ----------------------------------------------------------------------------
// REG-02: base_xp / base_cr no manipulables con escritura directa
// ----------------------------------------------------------------------------
describe('REG-02 recompensas base forzadas también en escritura directa', () => {
  it('un UPDATE directo de base_xp/base_cr se sobreescribe con los valores oficiales', async () => {
    const res = await client.query(
      `insert into public.contracts (user_id, title, difficulty)
       values ($1, 'Victima rewrite', 'easy') returning id`,
      [user],
    )
    const id = res.rows[0].id

    // Ataque: subir la recompensa directamente (antes el trigger no cubría
    // UPDATE de base_xp/base_cr, solo cambios de difficulty).
    await client.query(
      `update public.contracts set base_xp = 99999, base_cr = 99999 where id = $1`,
      [id],
    )
    const after = await client.query(
      `select base_xp, base_cr from public.contracts where id = $1`,
      [id],
    )
    expect(after.rows[0].base_xp).toBe(20) // easy oficial
    expect(after.rows[0].base_cr).toBe(10)
  })
})

// ----------------------------------------------------------------------------
// REG-03: helpers internos sin EXECUTE para roles de cliente
// ----------------------------------------------------------------------------
describe('REG-03 helpers internos no expuestos como RPC', () => {
  it('apply_wallet_tx / apply_xp / notify_user / check_achievements → permiso denegado', async () => {
    const attempts: [string, string, unknown[]][] = [
      [
        'select public.apply_wallet_tx($1, $2, 0, 0, null, null, null)',
        'apply_wallet_tx',
        [user, 'admin_adjustment'],
      ],
      [
        'select public.apply_xp($1, $2, gen_random_uuid(), 100, null)',
        'apply_xp',
        [user, 'contract'],
      ],
      [
        "select public.notify_user($1, 'level_up', 'x', 'y')",
        'notify_user',
        [user],
      ],
      ['select public.check_achievements($1)', 'check_achievements', [user]],
      ['select public.level_from_xp(100)', 'level_from_xp', []],
      ['select public.get_economy_settings()', 'get_economy_settings', []],
    ]
    for (const [sql, name, args] of attempts) {
      await expectPgError(() => client.query(sql, args), 'permission')
      void name
    }
  })

  it('las RPC públicas del motor SÍ siguen invocables (complete_contract etc.)', async () => {
    const res = await client.query(
      `insert into public.contracts (user_id, title, difficulty, deadline_at)
       values ($1, 'RPC sigue ok', 'easy', now() + interval '5 days') returning id`,
      [user],
    )
    await client.query('select public.accept_contract($1)', [res.rows[0].id])
    const done = await client.query(
      'select public.complete_contract($1, gen_random_uuid()) as result',
      [res.rows[0].id],
    )
    expect(done.rows[0].result.ok).toBe(true)
    expect(done.rows[0].result.cr_awarded).toBeGreaterThanOrEqual(10)
  })

  it('un usuario no puede otorgarse logros de otro ni a sí mismo vía helper', async () => {
    await expectPgError(
      () =>
        client.query("select public.unlock_achievement($1, 'negotiator')", [user]),
      'permission',
    )
  })
})

// ----------------------------------------------------------------------------
// REG-04: carrera en el presupuesto de hitos
// ----------------------------------------------------------------------------
describe('REG-04 presupuesto de hitos ante escrituras concurrentes', () => {
  it('dos hitos concurrentes que exceden el presupuesto: solo entra uno', async () => {
    const c = await client.query(
      `insert into public.contracts (user_id, title, difficulty, deadline_at)
       values ($1, 'Contrato carrera', 'easy', now() + interval '10 days') returning id`,
      [user],
    )
    const contractId = c.rows[0].id
    // easy = 20 XP / 10 CR. Dos hitos de 15 XP juntos exceden (30 > 20);
    // por separado, el primero cabe (15 ≤ 20) y el segundo no.
    const insertMilestone = (title: string) =>
      client.query(
        `insert into public.milestones (user_id, contract_id, title, reward_xp, reward_cr)
         values ($1, $2, $3, 15, 0)`,
        [user, contractId, title],
      )

    const results = await Promise.allSettled([
      insertMilestone('Carrera A'),
      insertMilestone('Carrera B'),
    ])
    const ok = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')
    expect(ok.length).toBe(1)
    expect(rejected.length).toBe(1)

    const total = await client.query(
      `select coalesce(sum(reward_xp), 0)::int as xp from public.milestones where contract_id = $1`,
      [contractId],
    )
    expect(total.rows[0].xp).toBe(15) // nunca supera el presupuesto
  })

  it('hitos secuenciales dentro del presupuesto siguen funcionando', async () => {
    const c = await client.query(
      `insert into public.contracts (user_id, title, difficulty, deadline_at)
       values ($1, 'Contrato secuencial', 'normal', now() + interval '10 days') returning id`,
      [user],
    )
    // normal = 50 XP / 25 CR: 5 hitos de (10, 5) caben exacto.
    for (let i = 1; i <= 5; i++) {
      await client.query(
        `insert into public.milestones (user_id, contract_id, title, reward_xp, reward_cr, position)
         values ($1, $2, $3, 10, 5, $4)`,
        [user, c.rows[0].id, `Hito seq ${i}`, i],
      )
    }
    const total = await client.query(
      `select coalesce(sum(reward_xp), 0)::int as xp, coalesce(sum(reward_cr), 0)::int as cr
       from public.milestones where contract_id = $1`,
      [c.rows[0].id],
    )
    expect(total.rows[0].xp).toBe(50)
    expect(total.rows[0].cr).toBe(25)
  })
})
