/**
 * TASK DEAL — Servicio de contratos
 * ----------------------------------------------------------------------------
 * Reglas de negocio del lado servidor. Las transiciones de estado y pagos
 * SIEMPRE vía RPC (migración 0004); aquí solo se orquestan lecturas y
 * validaciones previas. El cliente jamás envía valores económicos.
 */
import { server, type TypedClient } from '../supabase/clients'
import { AppError, toAppError } from '../errors'
import type {
  CompleteContractResult,
  CompleteMilestoneResult,
  Contract,
  Milestone,
  ContractCategory,
} from '../database.types'
import type { CreateContractInput, UpdateContractInput } from '../validations'

// -- Lecturas --------------------------------------------------------------------

export type ContractWithMilestones = Contract & { milestones: Milestone[] }

async function fetchMilestones(supabase: TypedClient, contractIds: string[]): Promise<Map<string, Milestone[]>> {
  if (contractIds.length === 0) return new Map()
  const { data, error } = await supabase
    .from('milestones')
    .select('*')
    .in('contract_id', contractIds)
    .order('position', { ascending: true })
  if (error) throw toAppError(error)
  const map = new Map<string, Milestone[]>()
  for (const m of (data ?? []) as Milestone[]) {
    const list = map.get(m.contract_id) ?? []
    list.push(m)
    map.set(m.contract_id, list)
  }
  return map
}

export async function listContracts(
  status?: Contract['status'][],
  archived = false,
): Promise<ContractWithMilestones[]> {
  const supabase = await server()
  let query = supabase
    .from('contracts')
    .select('*')
    .eq('archived', archived)
    .order('created_at', { ascending: false })
    .limit(200)
  if (status && status.length > 0) query = query.in('status', status)

  const { data, error } = await query
  if (error) throw toAppError(error)

  const contracts = (data ?? []) as Contract[]
  const msMap = await fetchMilestones(supabase, contracts.map((c) => c.id))
  return contracts.map((c) => ({ ...c, milestones: msMap.get(c.id) ?? [] }))
}

export async function getContract(id: string): Promise<ContractWithMilestones> {
  const supabase = await server()
  const { data, error } = await supabase.from('contracts').select('*').eq('id', id).maybeSingle()
  if (error) throw toAppError(error)
  if (!data) throw new AppError('ERR_CONTRACT_NOT_FOUND', 'El contrato no existe o no es tuyo.', 404)

  const msMap = await fetchMilestones(supabase, [id])
  return { ...(data as Contract), milestones: msMap.get(id) ?? [] }
}

export async function listCategories(): Promise<ContractCategory[]> {
  const supabase = await server()
  const { data, error } = await supabase
    .from('contract_categories')
    .select('*')
    .order('name')
  if (error) throw toAppError(error)
  return (data ?? []) as ContractCategory[]
}

// -- Creación / edición ------------------------------------------------------------

/**
 * Crea un contrato en borrador con sus hitos. base_xp/base_cr los fuerza el
 * trigger contracts_enforce_rewards (el payload nunca los incluye).
 */
export async function createContract(input: CreateContractInput): Promise<Contract> {
  const supabase = await server()

  const payload = {
    title: input.title,
    description: input.description || null,
    category_id: input.category_id || null,
    difficulty: input.difficulty,
    estimated_minutes: input.estimated_minutes ?? null,
    deadline_at: input.deadline_at,
    goal_id: input.goal_id,
  }

  const { data, error } = await supabase
    .from('contracts')
    .insert(payload)
    .select('*')
    .single()
  if (error) throw toAppError(error)

  const contract = data as Contract

  if (input.milestones.length > 0) {
    const rows = input.milestones.map((m, i) => ({
      user_id: contract.user_id,
      contract_id: contract.id,
      title: m.title,
      description: m.description || null,
      reward_xp: m.reward_xp,
      reward_cr: m.reward_cr,
      position: i,
    }))
    const { error: msError } = await supabase.from('milestones').insert(rows)
    if (msError) throw toAppError(msError)
  }

  return contract
}

/** Edita campos no económicos de un contrato en borrador. */
export async function updateContract(id: string, input: UpdateContractInput): Promise<void> {
  const supabase = await server()
  const current = await getContract(id)
  if (current.status !== 'draft') {
    throw new AppError(
      'ERR_INVALID_STATUS',
      'Solo los contratos en borrador pueden editarse por completo.',
      409,
    )
  }

  const { error } = await supabase
    .from('contracts')
    .update({
      title: input.title,
      description: input.description || null,
      category_id: input.category_id,
      estimated_minutes: input.estimated_minutes ?? null,
      goal_id: input.goal_id,
    })
    .eq('id', id)
  if (error) throw toAppError(error)
}

export async function archiveContract(id: string, archived: boolean): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.from('contracts').update({ archived }).eq('id', id)
  if (error) throw toAppError(error)
}

// -- Máquina de estados (todas vía RPC) ---------------------------------------------

type ContractRpc =
  | 'accept_contract'
  | 'start_contract'
  | 'submit_contract_for_review'
  | 'cancel_contract'
  | 'reschedule_contract'

async function callStatusRpc(
  fn: ContractRpc,
  args: { p_contract_id: string; p_new_deadline?: string; p_reason?: string | null },
): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.rpc(fn as 'accept_contract', args)
  if (error) throw toAppError(error)
}

export async function acceptContract(id: string): Promise<void> {
  await callStatusRpc('accept_contract', { p_contract_id: id })
}

export async function startContract(id: string): Promise<void> {
  await callStatusRpc('start_contract', { p_contract_id: id })
}

export async function submitForReview(id: string): Promise<void> {
  await callStatusRpc('submit_contract_for_review', { p_contract_id: id })
}

export async function cancelContract(id: string, reason?: string): Promise<void> {
  await callStatusRpc('cancel_contract', { p_contract_id: id, p_reason: reason || null })
}

export async function rescheduleContract(
  id: string,
  deadlineAt: string,
  reason?: string,
): Promise<void> {
  await callStatusRpc('reschedule_contract', {
    p_contract_id: id,
    p_new_deadline: deadlineAt,
    p_reason: reason || null,
  })
}

export async function completeContract(
  id: string,
  idempotencyKey?: string,
): Promise<CompleteContractResult> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('complete_contract', {
    p_contract_id: id,
    p_idempotency_key: idempotencyKey ?? crypto.randomUUID(),
  })
  if (error) throw toAppError(error)
  return data as CompleteContractResult
}

export async function completeMilestone(
  id: string,
  idempotencyKey?: string,
): Promise<CompleteMilestoneResult> {
  const supabase = await server()
  const { data, error } = await supabase.rpc('complete_milestone', {
    p_milestone_id: id,
    p_idempotency_key: idempotencyKey ?? crypto.randomUUID(),
  })
  if (error) throw toAppError(error)
  return data as CompleteMilestoneResult
}

// -- Vencimientos ------------------------------------------------------------------

/** Marca vencidos los contratos pasados de fecha (llamado al entrar al dashboard). */
export async function sweepExpired(): Promise<void> {
  try {
    const supabase = await server()
    // UNA sola RPC (migración 0011): barrido de vencidos + avisos.
    await supabase.rpc('maintenance_sweep')
  } catch {
    // No bloquea la carga del dashboard si el barrido falla puntualmente.
  }
}

// -- Categorías ---------------------------------------------------------------------

export async function createCategory(input: { name: string; color?: string; icon?: string }) {
  const supabase = await server()
  const { data, error } = await supabase
    .from('contract_categories')
    .insert({ name: input.name, color: input.color ?? '#24A875', icon: input.icon || null })
    .select('*')
    .single()
  if (error) throw toAppError(error)
  return data as ContractCategory
}

export async function deleteCategory(id: string): Promise<void> {
  const supabase = await server()
  const { error } = await supabase.from('contract_categories').delete().eq('id', id)
  if (error) throw toAppError(error)
}
