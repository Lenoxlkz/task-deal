/**
 * TASK DEAL — Servicio de recompensas, logros y notificaciones
 * ----------------------------------------------------------------------------
 * El canje SIEMPRE por RPC atómica (migración 0004): valida saldo, cobra,
 * marca la recompensa y registra el libro mayor en una transacción.
 */
import { server } from '../supabase/clients'
import { AppError, toAppError } from '../errors'
import type {
  Achievement,
  Notification,
  RedeemResult,
  Reward,
  UserAchievement,
} from '../database.types'

// -- Recompensas -----------------------------------------------------------------

export type RewardWithUnlocked = Reward & { unlocked: boolean }

export async function listRewards(): Promise<RewardWithUnlocked[]> {
  const supabase = await server()
  const [{ data: rewards, error }, wallet] = await Promise.all([
    supabase.from('rewards').select('*').order('created_at', { ascending: false }),
    supabase.from('wallets').select('available_cr').maybeSingle(),
  ])
  if (error) throw toAppError(error)
  const available = (wallet.data as { available_cr: number } | null)?.available_cr ?? 0
  return ((rewards ?? []) as Reward[]).map((r) => ({
    ...r,
    unlocked: r.status === 'available' && r.cost_cr <= available,
  }))
}

export async function createReward(input: {
  title: string
  description?: string | null
  image_url?: string | null
  type: Reward['type']
  cost_cr: number
}): Promise<Reward> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('rewards')
    .insert({
      title: input.title,
      description: input.description || null,
      image_url: input.image_url || null,
      type: input.type,
      cost_cr: input.cost_cr,
    })
    .select('*')
    .single()
  if (error) throw toAppError(error)
  return data as Reward
}

export async function updateReward(
  id: string,
  input: Partial<{
    title: string
    description: string | null
    image_url: string | null
    type: Reward['type']
    cost_cr: number
    status: Reward['status']
  }>,
): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.from('rewards').update(input).eq('id', id)
  if (error) throw toAppError(error)
}

export async function deleteReward(id: string): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.from('rewards').delete().eq('id', id)
  if (error) throw toAppError(error)
}

export async function redeemReward(
  rewardId: string,
  idempotencyKey?: string,
): Promise<RedeemResult> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('redeem_reward', {
    p_reward_id: rewardId,
    p_idempotency_key: idempotencyKey ?? crypto.randomUUID(),
  })
  if (error) throw toAppError(error)
  return data as RedeemResult
}

// -- Logros ------------------------------------------------------------------------

export async function listAchievements(): Promise<(Achievement & { unlocked_at: string | null })[]> {
  const supabase = await server()
  const [{ data: all, error }, { data: mine, error: mineError }] = await Promise.all([
    supabase.from('achievements').select('*').order('sort_order'),
    supabase.from('user_achievements').select('achievement_id, unlocked_at'),
  ])
  if (error) throw toAppError(error)
  if (mineError) throw toAppError(mineError)

  const unlockedMap = new Map<string, string>(
    ((mine ?? []) as UserAchievement[]).map((u) => [u.achievement_id, u.unlocked_at]),
  )
  return ((all ?? []) as Achievement[]).map((a) => ({
    ...a,
    unlocked_at: unlockedMap.get(a.id) ?? null,
  }))
}

// -- Notificaciones -------------------------------------------------------------------

export async function listNotifications(limit = 30): Promise<Notification[]> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(limit, 100))
  if (error) throw toAppError(error)
  return (data ?? []) as Notification[]
}

export async function unreadCount(): Promise<number> {
  const supabase = await server()
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('read', false)
  if (error) throw toAppError(error)
  return count ?? 0
}

/**
 * Todo el TopBar en UNA RPC (migración 0011): perfil + saldo + notificaciones
 * + cofres pendientes. Antes eran 4 consultas: con Vercel (iad1) y Supabase
 * (us-west-2) cada round-trip paga ~70-90 ms.
 */
export async function getTopBarState(): Promise<{
  username: string
  avatarUrl: string | null
  available: number
  allocated: number
  unread: number
  notifications: Notification[]
}> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('top_bar_state')
  if (error) throw toAppError(error)
  const raw = (data ?? {}) as {
    username?: string
    avatar_url?: string | null
    available_cr?: number
    allocated_cr?: number
    unread?: number
    notifications?: Notification[]
  }
  return {
    username: raw.username ?? '',
    avatarUrl: raw.avatar_url ?? null,
    available: typeof raw.available_cr === 'number' ? raw.available_cr : 0,
    allocated: typeof raw.allocated_cr === 'number' ? raw.allocated_cr : 0,
    unread: typeof raw.unread === 'number' ? raw.unread : 0,
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id)
  if (error) throw toAppError(error)
}

export async function markAllNotificationsRead(): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.from('notifications').update({ read: true }).eq('read', false)
  if (error) throw toAppError(error)
}
