/**
 * TASK DEAL — Servicio de objetivos, billetera y analíticas
 * ----------------------------------------------------------------------------
 * Los movimientos de CR (asignar/liberar) van SIEMPRE por RPC atómica.
 * Las lecturas usan vistas enriquecidas (v_goal_progress) y RPC agregadas.
 */
import { server } from '../supabase/clients'
import { AppError, toAppError } from '../errors'
import { currentUser } from '../session'
import { economy } from '../economy'
import type {
  AllocateResult,
  Analytics,
  Difficulty,
  Goal,
  GoalProgress,
  ReleaseResult,
  Transaction,
  Wallet,
  XpEvent,
  Profile,
  EconomySettings,
  ContractCompletion,
} from '../database.types'

// -- Objetivos -------------------------------------------------------------------

export async function listGoals(): Promise<GoalProgress[]> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('v_goal_progress')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw toAppError(error)
  return (data ?? []) as GoalProgress[]
}

export async function getGoal(id: string): Promise<GoalProgress> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('v_goal_progress')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw toAppError(error)
  if (!data) throw new AppError('ERR_GOAL_NOT_FOUND', 'El objetivo no existe o no es tuyo.', 404)
  return data as GoalProgress
}

export async function createGoal(input: {
  title: string
  description?: string | null
  image_url?: string | null
  target_cr: number
  priority: Goal['priority']
  target_date?: string | null
}): Promise<Goal> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('goals')
    .insert({
      title: input.title,
      description: input.description || null,
      image_url: input.image_url || null,
      target_cr: input.target_cr,
      priority: input.priority,
      target_date: input.target_date || null,
    })
    .select('*')
    .single()
  if (error) throw toAppError(error)
  return data as Goal
}

export async function updateGoal(
  id: string,
  input: Partial<{
    title: string
    description: string | null
    image_url: string | null
    target_cr: number
    priority: Goal['priority']
    target_date: string | null
    status: Goal['status']
  }>,
): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.from('goals').update(input).eq('id', id)
  if (error) throw toAppError(error)
}

export async function deleteGoal(id: string): Promise<void> {
  const supabase = await server()
  // on delete restrict en goal_allocations: la BD bloquea si hay reservas.
  const { error } = await supabase.from('goals').delete().eq('id', id)
  if (error) throw toAppError(error)
}

// -- Movimientos de CR (RPC atómicas) ----------------------------------------------

export async function allocateToGoal(
  goalId: string,
  amountCr: number,
  idempotencyKey?: string,
): Promise<AllocateResult> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('allocate_to_goal', {
    p_goal_id: goalId,
    p_amount_cr: amountCr,
    p_idempotency_key: idempotencyKey ?? crypto.randomUUID(),
  })
  if (error) throw toAppError(error)
  return data as AllocateResult
}

export async function releaseFromGoal(
  goalId: string,
  amountCr: number,
  idempotencyKey?: string,
): Promise<ReleaseResult> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('release_from_goal', {
    p_goal_id: goalId,
    p_amount_cr: amountCr,
    p_idempotency_key: idempotencyKey ?? crypto.randomUUID(),
  })
  if (error) throw toAppError(error)
  return data as ReleaseResult
}

// -- Billetera / libro mayor ---------------------------------------------------------

export async function getWallet(): Promise<Wallet> {
  const supabase = await server()
  const { data, error } = await supabase.from('wallets').select('*').maybeSingle()
  if (error) throw toAppError(error)
  if (!data) throw new AppError('ERR_WALLET_NOT_FOUND', 'No se encontró la billetera.', 500)
  return data as Wallet
}

export async function listTransactions(limit = 50): Promise<Transaction[]> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(limit, 200))
  if (error) throw toAppError(error)
  return (data ?? []) as Transaction[]
}

export async function listXpEvents(limit = 50): Promise<XpEvent[]> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('xp_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(limit, 200))
  if (error) throw toAppError(error)
  return (data ?? []) as XpEvent[]
}

// -- Perfil / progresión --------------------------------------------------------------

export async function getProfile(): Promise<Profile> {
  const supabase = await server()
  const { data, error } = await supabase.from('profiles').select('*').maybeSingle()
  if (error) throw toAppError(error)
  if (!data) throw new AppError('ERR_PROFILE_NOT_FOUND', 'No se encontró el perfil.', 500)
  return data as Profile
}

export async function updateProfile(input: Partial<Profile>): Promise<void> {
  const supabase = await server()
  // PostgREST exige WHERE en los PATCH: sin filtro responde 400
  // ("UPDATE requires a WHERE clause") y el guardado del perfil fallaba
  // con un 500 en producción.
  const { error } = await supabase
    .from('profiles')
    .update(input)
    .eq('id', (await currentUser())!)
  if (error) throw toAppError(error)
}

/** Configuración económica global (legible por usuarios autenticados). */
export async function getEconomySettings(): Promise<EconomySettings | null> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('economy_settings')
    .select('settings')
    .eq('id', 1)
    .maybeSingle()
  if (error || !data) return null
  return (data as { settings: EconomySettings }).settings
}

// -- Analíticas / actividad / historial ------------------------------------------------

/**
 * Forma REAL que devuelve el RPC `get_analytics()` (migración 0005): un objeto
 * JSON anidado. El tipo `Analytics` que consume la UI es plano, por lo que
 * esta función actúa de adaptador defensivo.
 */
type AnalyticsRaw = {
  contracts?: Partial<{
    total: number
    completed: number
    expired: number
    cancelled: number
    accepted: number
    active: number
    drafts: number
    archived: number
    completion_rate: number
    estimated_minutes_completed: number
  }>
  early_completions?: number
  economy?: Partial<{
    cr_earned: number
    cr_spent: number
    cr_available: number
    cr_allocated: number
  }>
  goals_completed?: number
  streak_weeks?: number
  monthly?: { month: string; completed: number; xp: number; cr_earned: number; cr_spent: number }[]
  weekly_xp?: { week_start: string; xp: number }[]
  by_difficulty?: Record<string, { total: number; completed: number } | undefined>
}

const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback

export async function getAnalytics(): Promise<Analytics> {
  const supabase = await server()
  const [{ data: raw, error }, profile] = await Promise.all([
    supabase.rpc('get_analytics'),
    getProfile(),
  ])
  if (error) throw toAppError(error)

  // El RPC devuelve el JSON anidado documentado en la migración 0005; el
  // tipo genérico del cliente declara el contrato plano de la UI, de ahí
  // el doble cast. Nunca confiar en claves ausentes (cuenta nueva, etc.).
  const r = (raw ?? {}) as unknown as AnalyticsRaw
  const c = r.contracts ?? {}
  const eco = r.economy ?? {}
  const prog = economy.progression(profile.xp_total)

  return {
    completed: num(c.completed),
    expired: num(c.expired),
    cancelled: num(c.cancelled),
    active: num(c.active),
    drafts: num(c.drafts),
    archived: num(c.archived),
    accepted: num(c.accepted),
    completion_rate: num(c.completion_rate),
    early_completions: num(r.early_completions),
    estimated_minutes: num(c.estimated_minutes_completed),
    cr_earned: num(eco.cr_earned),
    cr_spent: num(eco.cr_spent),
    available_cr: num(eco.cr_available),
    allocated_cr: num(eco.cr_allocated),
    goals_completed: num(r.goals_completed),
    streak_weeks: num(r.streak_weeks),
    level: prog.level,
    xp_total: prog.xpTotal,
    xp_for_next: prog.xpForNext,
    rank: prog.rank,
    months: (Array.isArray(r.monthly) ? r.monthly : []).map((m) => ({
      month: String(m?.month ?? ''),
      completed: num(m?.completed),
      xp: num(m?.xp),
      cr_earned: num(m?.cr_earned),
      cr_spent: num(m?.cr_spent),
    })),
    weeks: (Array.isArray(r.weekly_xp) ? r.weekly_xp : []).map((w) => ({
      week_start: String(w?.week_start ?? ''),
      xp: num(w?.xp),
    })),
    difficulty: Object.entries(r.by_difficulty ?? {}).map(([key, v]) => ({
      difficulty: key as Difficulty,
      completed: num(v?.completed),
      // El RPC no desglosa CR por dificultad; la UI solo dibuja "completados".
      cr_earned: 0,
    })),
  }
}

export async function listActivity(limit = 30): Promise<
  { kind: string; title: string; amount_cr: number | null; occurred_at: string }[]
> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('v_activity')
    .select('kind, title, amount_cr, occurred_at')
    .order('occurred_at', { ascending: false })
    .limit(Math.min(limit, 100))
  if (error) throw toAppError(error)
  return (data ?? []) as {
    kind: string
    title: string
    amount_cr: number | null
    occurred_at: string
  }[]
}

export async function listCompletions(limit = 50): Promise<ContractCompletion[]> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('contract_completions')
    .select('*')
    .order('completed_at', { ascending: false })
    .limit(Math.min(limit, 200))
  if (error) throw toAppError(error)
  return (data ?? []) as ContractCompletion[]
}
