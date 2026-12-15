/**
 * Pruebas unitarias de validaciones Zod: reglas de entrada de usuario
 * compartidas entre cliente y servidor.
 */
import { describe, expect, it } from 'vitest'
import {
  registerSchema,
  loginSchema,
  createContractSchema,
  createGoalSchema,
  createRewardSchema,
  allocateSchema,
  rescheduleSchema,
} from '@/lib/validations'

describe('registerSchema', () => {
  it('acepta un registro válido', () => {
    const r = registerSchema.safeParse({
      username: 'estratega_99',
      email: 'user@test.com',
      password: 'contrasena1',
    })
    expect(r.success).toBe(true)
  })

  it('normaliza el correo a minúsculas', () => {
    const r = registerSchema.parse({
      username: 'abc',
      email: 'USER@Test.COM',
      password: 'contrasena1',
    })
    expect(r.email).toBe('user@test.com')
  })

  it('rechaza contraseñas sin número', () => {
    const r = registerSchema.safeParse({
      username: 'abc',
      email: 'a@b.co',
      password: 'soloLetras',
    })
    expect(r.success).toBe(false)
  })

  it('rechaza usernames con caracteres raros', () => {
    const r = registerSchema.safeParse({
      username: 'hack<script>',
      email: 'a@b.co',
      password: 'contrasena1',
    })
    expect(r.success).toBe(false)
  })
})

describe('createContractSchema', () => {
  const base = {
    title: 'Mi contrato',
    difficulty: 'hard' as const,
  }

  it('deadline vacío → null (sin límite)', () => {
    const r = createContractSchema.parse({ ...base, deadline_at: '' })
    expect(r.deadline_at).toBeNull()
  })

  it('deadline pasado → error', () => {
    const r = createContractSchema.safeParse({
      ...base,
      deadline_at: '2020-01-01T00:00:00.000Z',
    })
    expect(r.success).toBe(false)
  })

  it('dificultad inválida → error', () => {
    const r = createContractSchema.safeParse({ ...base, difficulty: 'impossible' })
    expect(r.success).toBe(false)
  })

  it('hitos válidos pasan; la suma del presupuesto la valida el servidor SQL', () => {
    const r = createContractSchema.safeParse({
      ...base,
      milestones: [{ title: 'Hito 1', reward_xp: 20, reward_cr: 10, description: '' }],
    })
    expect(r.success).toBe(true)
  })

  it('más de 10 hitos → error', () => {
    const r = createContractSchema.safeParse({
      ...base,
      milestones: Array.from({ length: 11 }, (_, i) => ({
        title: `Hito ${i}`,
        reward_xp: 0,
        reward_cr: 0,
      })),
    })
    expect(r.success).toBe(false)
  })

  it('NUNCA acepta valores económicos del contrato (los fija el servidor)', () => {
    const r = createContractSchema.safeParse({
      ...base,
      base_xp: 99999,
      base_cr: 99999,
    })
    // Los campos desconocidos los ignora zod por defecto (strip), pero el
    // payload SQL jamás los incluye: el trigger los sobreescribe igualmente.
    expect(r.success).toBe(true)
    if (r.success) {
      expect('base_xp' in r.data).toBe(false)
      expect('base_cr' in r.data).toBe(false)
    }
  })
})

describe('createGoalSchema / createRewardSchema', () => {
  it('objetivo válido', () => {
    const r = createGoalSchema.parse({
      title: 'Consola nueva',
      target_cr: 1500,
      priority: 'high',
      target_date: '',
    })
    expect(r.priority).toBe('high')
  })

  it('target_cr 0 o negativo → error', () => {
    expect(createGoalSchema.safeParse({ title: 'X', target_cr: 0 }).success).toBe(false)
    expect(createGoalSchema.safeParse({ title: 'X', target_cr: -10 }).success).toBe(false)
  })

  it('recompensa válida', () => {
    const r = createRewardSchema.parse({ title: 'Cena', cost_cr: 100, type: 'experience' })
    expect(r.cost_cr).toBe(100)
  })
})

describe('allocateSchema (movimientos de CR)', () => {
  it('cantidad positiva entera válida', () => {
    const r = allocateSchema.parse({ amount_cr: 50 })
    expect(r.amount_cr).toBe(50)
  })

  it('cantidad negativa, cero o decimal → error', () => {
    expect(allocateSchema.safeParse({ amount_cr: -1 }).success).toBe(false)
    expect(allocateSchema.safeParse({ amount_cr: 0 }).success).toBe(false)
    expect(allocateSchema.safeParse({ amount_cr: 1.5 }).success).toBe(false)
  })
})

describe('rescheduleSchema', () => {
  it('fecha futura válida', () => {
    const r = rescheduleSchema.safeParse({
      deadline_at: new Date(Date.now() + 86_400_000).toISOString(),
    })
    expect(r.success).toBe(true)
  })

  it('fecha pasada → error', () => {
    const r = rescheduleSchema.safeParse({
      deadline_at: new Date(Date.now() - 86_400_000).toISOString(),
    })
    expect(r.success).toBe(false)
  })
})

describe('loginSchema', () => {
  it('email y contraseña válidos', () => {
    const r = loginSchema.safeParse({ email: 'a@b.co', password: '12345678' })
    expect(r.success).toBe(true)
  })

  it('correo inválido → error', () => {
    expect(loginSchema.safeParse({ email: 'no-es-correo', password: '12345678' }).success).toBe(false)
  })
})
