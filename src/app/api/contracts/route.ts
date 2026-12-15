/**
 * POST /api/contracts — Crear contrato en borrador (con hitos opcionales).
 * GET  /api/contracts — Listar contratos del usuario.
 */
import { parseBody, withAuth } from '@/lib/api'
import { createContract, listContracts } from '@/lib/services/contracts'
import { createContractSchema } from '@/lib/validations'
import type { ContractStatus } from '@/lib/database.types'

// GET lee cookies (sesión): siempre dinámico.
export const instant = false

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, createContractSchema)
      if (!parsed.ok) return parsed.response
      const contract = await createContract(parsed.data)
      return Response.json({ ok: true, contract }, { status: 201 })
    },
    20,
  )
}

export async function GET(req: Request) {
  return withAuth(req, async () => {
    const url = new URL(req.url)
    const statusParam = url.searchParams.get('status')
    const archived = url.searchParams.get('archived') === 'true'
    const validStatuses: ContractStatus[] = [
      'draft',
      'available',
      'in_progress',
      'in_review',
      'completed',
      'expired',
      'cancelled',
    ]
    const status = statusParam
      ?.split(',')
      .filter((s): s is ContractStatus => validStatuses.includes(s as ContractStatus))
    const contracts = await listContracts(status, archived)
    return Response.json({ contracts })
  })
}
