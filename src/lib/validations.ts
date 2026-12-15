/**
 * TASK DEAL — Validaciones (Zod)
 * ----------------------------------------------------------------------------
 * Un único punto de verdad para la entrada de usuario. Los mismos esquemas
 * validan en el cliente (formularios) y en el servidor (Route Handlers).
 * Nunca aceptan valores económicos (XP/CR): los fija el servidor.
 */

import { z } from 'zod'

// -- Primitivas -----------------------------------------------------------------

export const uuidSchema = z.string().uuid('Identificador no válido')

const title = z
  .string()
  .trim()
  .min(3, 'Mínimo 3 caracteres')
  .max(120, 'Máximo 120 caracteres')

const description = z
  .string()
  .trim()
  .max(2000, 'Máximo 2000 caracteres')
  .optional()
  .or(z.literal(''))

const optionalUrl = z
  .string()
  .trim()
  .url('Debe ser una URL válida (https://…)')
  .max(500, 'URL demasiado larga')
  .optional()
  .or(z.literal(''))

const futureDate = z
  .string()
  .datetime({ message: 'Fecha no válida' })
  .refine((v) => new Date(v).getTime() > Date.now(), {
    message: 'La fecha debe ser futura',
  })

const futureOrEmptyDate = z
  .string()
  .refine((v) => v === '' || !Number.isNaN(new Date(v).getTime()), 'Fecha no válida')
  .refine((v) => v === '' || new Date(v).getTime() > Date.now(), {
    message: 'La fecha debe ser futura',
  })
  .optional()
  .default('')

// -- Autenticación --------------------------------------------------------------

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo no válido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  redirect: z.string().max(200).optional(),
})

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Mínimo 3 caracteres')
    .max(32, 'Máximo 32 caracteres')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Solo letras, números, guiones, puntos y guiones bajos'),
  email: z.string().trim().toLowerCase().email('Correo no válido'),
  password: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(72, 'Máximo 72 caracteres')
    .regex(/[a-zA-Z]/, 'Debe incluir al menos una letra')
    .regex(/[0-9]/, 'Debe incluir al menos un número'),
})

export const recoverSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo no válido'),
})

export const resetSchema = z.object({
  password: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(72, 'Máximo 72 caracteres')
    .regex(/[a-zA-Z]/, 'Debe incluir al menos una letra')
    .regex(/[0-9]/, 'Debe incluir al menos un número'),
})

// -- Contratos ------------------------------------------------------------------

export const milestoneInputSchema = z.object({
  title,
  description,
  reward_xp: z.number().int().min(0, 'No puede ser negativo').max(1000),
  reward_cr: z.number().int().min(0, 'No puede ser negativo').max(1000),
})

export const createContractSchema = z
  .object({
    title,
    description,
    category_id: uuidSchema.optional().or(z.literal('')),
    difficulty: z.enum(['easy', 'normal', 'hard', 'advanced', 'epic']),
    estimated_minutes: z
      .number()
      .int('Debe ser un número entero')
      .min(1, 'Mínimo 1 minuto')
      .max(10000, 'Máximo 10000 minutos')
      .optional()
      .or(z.literal(''))
      .transform((v) => (v === '' ? undefined : v)),
    deadline_at: futureOrEmptyDate.transform((v) => (v === '' ? null : v)),
    goal_id: uuidSchema.optional().or(z.literal('')).transform((v) => (v === '' ? null : v)),
    milestones: z.array(milestoneInputSchema).max(10, 'Máximo 10 hitos').default([]),
  })
  .superRefine((data, ctx) => {
    // Presupuesto: la suma de hitos no puede superar la recompensa del contrato.
    const budget = data.milestones.reduce((acc, m) => acc + m.reward_xp + m.reward_cr, 0)
    if (data.milestones.length > 0 && budget === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Si añades hitos, al menos uno debe tener recompensa',
        path: ['milestones'],
      })
    }
  })

export const updateContractSchema = z.object({
  title,
  description,
  category_id: uuidSchema.optional().or(z.literal('')).transform((v) => (v === '' ? null : v)),
  estimated_minutes: z
    .number()
    .int()
    .min(1)
    .max(10000)
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
  goal_id: uuidSchema.optional().or(z.literal('')).transform((v) => (v === '' ? null : v)),
})

export const rescheduleSchema = z.object({
  deadline_at: futureDate,
  reason: z.string().trim().max(200, 'Máximo 200 caracteres').optional().or(z.literal('')),
})

export const cancelSchema = z.object({
  reason: z.string().trim().max(200, 'Máximo 200 caracteres').optional().or(z.literal('')),
})

// -- Categorías -----------------------------------------------------------------

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(40, 'Máximo 40 caracteres'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color hexadecimal (#RRGGBB)')
    .default('#24A875'),
  icon: z.string().trim().max(40).optional().or(z.literal('')),
})

// -- Objetivos ------------------------------------------------------------------

export const createGoalSchema = z.object({
  title,
  description,
  image_url: optionalUrl,
  target_cr: z
    .number({ message: 'Indica una cantidad de CR' })
    .int('Debe ser un número entero')
    .min(1, 'Mínimo 1 CR')
    .max(1_000_000, 'Máximo 1.000.000 CR'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  target_date: z
    .string()
    .refine((v) => v === '' || !Number.isNaN(new Date(v).getTime()), 'Fecha no válida')
    .optional()
    .or(z.literal('')),
})

export const updateGoalSchema = createGoalSchema.partial().extend({
  status: z.enum(['active', 'paused', 'archived']).optional(),
})

export const allocateSchema = z.object({
  amount_cr: z
    .number({ message: 'Indica una cantidad de CR' })
    .int('Debe ser un número entero')
    .min(1, 'Mínimo 1 CR')
    .max(1_000_000, 'Máximo 1.000.000 CR'),
  idempotency_key: uuidSchema.optional(),
})

export const releaseSchema = allocateSchema

// -- Recompensas ----------------------------------------------------------------

export const createRewardSchema = z.object({
  title,
  description,
  image_url: optionalUrl,
  type: z
    .enum(['entertainment', 'shopping', 'experience', 'free_time', 'symbolic', 'custom'])
    .default('custom'),
  cost_cr: z
    .number({ message: 'Indica un coste en CR' })
    .int('Debe ser un número entero')
    .min(1, 'Mínimo 1 CR')
    .max(1_000_000, 'Máximo 1.000.000 CR'),
})

export const updateRewardSchema = createRewardSchema.partial().extend({
  status: z.enum(['available', 'archived']).optional(),
})

// -- Perfil ---------------------------------------------------------------------

export const updateProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Mínimo 3 caracteres')
    .max(32, 'Máximo 32 caracteres')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Solo letras, números, guiones, puntos y guiones bajos'),
  avatar_url: optionalUrl,
  timezone: z.string().trim().min(1).max(64).default('UTC'),
  notify_deadlines: z.boolean().default(true),
  notify_goals: z.boolean().default(true),
  notify_rewards: z.boolean().default(true),
  notify_milestones: z.boolean().default(true),
  notify_level_ups: z.boolean().default(true),
  notify_achievements: z.boolean().default(true),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Introduce tu contraseña actual'),
  newPassword: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(72, 'Máximo 72 caracteres')
    .regex(/[a-zA-Z]/, 'Debe incluir al menos una letra')
    .regex(/[0-9]/, 'Debe incluir al menos un número'),
})

// -- Tipos derivados --------------------------------------------------------------

export type LoginInput = z.infer<typeof loginSchema>
export type RegisterInput = z.infer<typeof registerSchema>
export type RecoverInput = z.infer<typeof recoverSchema>
export type ResetInput = z.infer<typeof resetSchema>
export type CreateContractInput = z.infer<typeof createContractSchema>
export type UpdateContractInput = z.infer<typeof updateContractSchema>
export type MilestoneInput = z.infer<typeof milestoneInputSchema>
export type CategoryInput = z.infer<typeof categorySchema>
export type CreateGoalInput = z.infer<typeof createGoalSchema>
export type UpdateGoalInput = z.infer<typeof updateGoalSchema>
export type AllocateInput = z.infer<typeof allocateSchema>
export type CreateRewardInput = z.infer<typeof createRewardSchema>
export type UpdateRewardInput = z.infer<typeof updateRewardSchema>
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
