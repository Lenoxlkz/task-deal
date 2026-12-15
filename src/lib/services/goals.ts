/**
 * TASK DEAL — Servicio de objetivos, billetera y analíticas
 * ----------------------------------------------------------------------------
 * Los movimientos de CR (asignar/liberar) van SIEMPRE por RPC atómica.
 * Las lecturas usan vistas enriquecidas (v_goal_progress) y RPC agregadas.
 */
import { server } from '../supabase/clients'
import { AppError, toAppError } from '../errors'
import type {
  AllocateResult,
  Analytics,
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
  const { error } = await supabase.from('profiles').update(input)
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

export async function getAnalytics(): Promise<Analytics> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('get_analytics')
  if (error) throw toAppError(error)
  return data as Analytics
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
