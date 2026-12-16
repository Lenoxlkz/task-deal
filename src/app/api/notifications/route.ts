/**
 * GET /api/notifications — Listar notificaciones recientes + contador de no leídas.
 */
import { withAuth } from '@/lib/api'
import { listNotifications, unreadCount } from '@/lib/services/rewards'


export async function GET(req: Request) {
  return withAuth(req, async () => {
    const [notifications, unread] = await Promise.all([listNotifications(), unreadCount()])
    return Response.json({ notifications, unread })
  })
}
