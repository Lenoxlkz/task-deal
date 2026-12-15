/**
 * POST /api/contracts/[id]/review — Enviar a revisión (en progreso → en revisión).
 */
import { withAuth } from '@/lib/api'
import { submitForReview } from '@/lib/services/contracts'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(req, async () => {
    const { id } = await ctx.params
    await submitForReview(id)
    return Response.json({ ok: true })
  })
}
