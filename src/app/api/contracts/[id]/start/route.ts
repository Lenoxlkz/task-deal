/**
 * POST /api/contracts/[id]/start — Comenzar contrato (disponible → en progreso).
 */
import { withAuth } from '@/lib/api'
import { startContract } from '@/lib/services/contracts'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(req, async () => {
    const { id } = await ctx.params
    await startContract(id)
    return Response.json({ ok: true })
  })
}
