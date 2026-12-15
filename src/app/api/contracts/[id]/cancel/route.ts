/**
 * POST /api/contracts/[id]/cancel — Cancelar contrato con motivo opcional.
 */
import { parseBody, withAuth } from '@/lib/api'
import { cancelContract } from '@/lib/services/contracts'
import { cancelSchema } from '@/lib/validations'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(req, async () => {
    const { id } = await ctx.params
    const parsed = await parseBody(req, cancelSchema)
    if (!parsed.ok) return parsed.response
    await cancelContract(id, parsed.data.reason || undefined)
    return Response.json({ ok: true })
  })
}
