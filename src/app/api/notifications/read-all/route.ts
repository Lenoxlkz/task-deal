/**
 * POST /api/notifications/read-all — Marcar todas las notificaciones como leídas.
 */
import { withAuth } from '@/lib/api'
import { markAllNotificationsRead } from '@/lib/services/rewards'

export async function POST(req: Request) {
  return withAuth(req, async () => {
    await markAllNotificationsRead()
    return Response.json({ ok: true })
  })
}
