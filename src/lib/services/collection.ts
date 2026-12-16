/**
 * TASK DEAL — Servicio de gamificación: cofres y colección
 * ----------------------------------------------------------------------------
 * La apertura SIEMPRE por RPC atómica `open_chest` (migración 0008): valida
 * cofres pendientes, tira la rareza y registra el ítem en una transacción.
 * El jardín se deriva de contract_completions (sin estado extra).
 */
import { server } from '../supabase/clients'
import { toAppError } from '../errors'
import type {
  ChestOpenResult,
  ChestStatus,
  CollectionItem,
  UserItem,
} from '../database.types'

/** Estado de cofres (ganados / abiertos / pendientes) + resumen de colección. */
export async function chestStatus(): Promise<ChestStatus> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('chest_status')
  if (error) throw toAppError(error)
  const s = (data ?? {}) as Partial<ChestStatus>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return {
    earned: num(s.earned),
    opened: num(s.opened),
    pending: num(s.pending),
    owned: num(s.owned),
    total: num(s.total),
  }
}

/** Abre un cofre pendiente (idempotente). Devuelve el ítem obtenido. */
export async function openChest(idempotencyKey?: string): Promise<ChestOpenResult> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('open_chest', {
    p_idempotency_key: idempotencyKey ?? crypto.randomUUID(),
  })
  if (error) throw toAppError(error)
  return data as ChestOpenResult
}

/** Catálogo completo + ítems obtenidos, cruzados para la cuadrícula. */
export async function listCollection(): Promise<{
  catalog: CollectionItem[]
  owned: UserItem[]
}> {
  const supabase = await server()
  const [items, mine] = await Promise.all([
    supabase.from('collection_items').select('*').order('rarity').order('sort'),
    supabase.from('user_items').select('*').order('acquired_at', { ascending: false }),
  ])
  if (items.error) throw toAppError(items.error)
  if (mine.error) throw toAppError(mine.error)
  return {
    catalog: (items.data ?? []) as CollectionItem[],
    owned: (mine.data ?? []) as UserItem[],
  }
}
