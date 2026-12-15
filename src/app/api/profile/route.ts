/**
 * POST /api/profile — Actualizar perfil y preferencias de notificación.
 * PATCH es más semántico, pero POST evita problemas con algunos proxies;
 * la semántica real es "actualización parcial".
 */
import { parseBody, withAuth } from '@/lib/api'
import { updateProfile } from '@/lib/services/goals'
import { updateProfileSchema } from '@/lib/validations'

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, updateProfileSchema)
      if (!parsed.ok) return parsed.response
      await updateProfile({
        username: parsed.data.username,
        avatar_url: parsed.data.avatar_url || null,
        timezone: parsed.data.timezone,
        notify_deadlines: parsed.data.notify_deadlines,
        notify_goals: parsed.data.notify_goals,
        notify_rewards: parsed.data.notify_rewards,
        notify_milestones: parsed.data.notify_milestones,
        notify_level_ups: parsed.data.notify_level_ups,
        notify_achievements: parsed.data.notify_achievements,
      })
      return Response.json({ ok: true })
    },
    15,
  )
}
