/**
 * POST /api/notifications/[id]/read — Marcar una notificación como leída.
 */
import { withAuth } from '@/lib/api'
import { markNotificationRead } from '@/lib/services/rewards'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(req, async () => {
    const { id } = await ctx.params
    await markNotificationRead(id)
    return Response.json({ ok: true })
  })
}
