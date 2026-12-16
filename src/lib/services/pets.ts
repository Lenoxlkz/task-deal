/**
 * TASK DEAL — Servicio de mascotas virtuales
 * ----------------------------------------------------------------------------
 * Adopción, estado (racha/etapa) y comida SIEMPRE por RPC atómicas de la
 * migración 0012. La mascota crece con la racha semanal de contratos
 * completados; la comida gasta CR del saldo libre (libro mayor real) pero
 * NO otorga ventajas: es compañía y motivación visual.
 */
import { server } from '../supabase/clients'
import { toAppError } from '../errors'
import type { PetSpecies, PetState } from '../database.types'

/** Catálogo de especies adoptables. */
export async function listPetSpecies(): Promise<PetSpecies[]> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('pet_species')
    .select('*')
    .order('sort')
  if (error) throw toAppError(error)
  return (data ?? []) as PetSpecies[]
}

/** Estado completo de la mascota (null si aún no ha adoptado ninguna). */
export async function petState(): Promise<PetState> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('pet_state')
  if (error) throw toAppError(error)
  return (data ?? { pet: null }) as PetState
}

/** Adopta una mascota (una por usuario, idempotente). */
export async function adoptPet(speciesKey: string, name: string): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.rpc('adopt_pet', {
    p_species_key: speciesKey,
    p_name: name,
  })
  if (error) throw toAppError(error)
}

/** Cambia el nombre de la mascota (2-24 caracteres). */
export async function renamePet(name: string): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.rpc('rename_pet', { p_name: name })
  if (error) throw toAppError(error)
}

/** Da de comer (gasta CR, cooldown 12 h). Devuelve el coste real. */
export async function feedPet(idempotencyKey?: string): Promise<number> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('feed_pet', {
    p_idempotency_key: idempotencyKey ?? crypto.randomUUID(),
  })
  if (error) throw toAppError(error)
  const cost = (data ?? {}) as { cost?: number }
  return typeof cost.cost === 'number' ? cost.cost : 0
}
