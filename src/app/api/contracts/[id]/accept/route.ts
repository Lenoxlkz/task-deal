/**
 * POST /api/contracts/[id]/accept — Aceptar contrato (borrador → disponible).
 */
import { withAuth } from '@/lib/api'
import { acceptContract } from '@/lib/services/contracts'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(req, async () => {
    const { id } = await ctx.params
    await acceptContract(id)
    return Response.json({ ok: true })
  })
}
