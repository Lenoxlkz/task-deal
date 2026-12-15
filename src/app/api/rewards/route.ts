/**
 * GET  /api/rewards — Listar recompensas con estado de desbloqueo.
 * POST /api/rewards — Crear recompensa personal.
 */
import { parseBody, withAuth } from '@/lib/api'
import { createReward, listRewards } from '@/lib/services/rewards'
import { createRewardSchema } from '@/lib/validations'

// GET lee cookies (sesión): siempre dinámico.
export const instant = false

export async function GET(req: Request) {
  return withAuth(req, async () => {
    const rewards = await listRewards()
    return Response.json({ rewards })
  })
}

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, createRewardSchema)
      if (!parsed.ok) return parsed.response
      const reward = await createReward({
        title: parsed.data.title,
        description: parsed.data.description || null,
        image_url: parsed.data.image_url || null,
        type: parsed.data.type,
        cost_cr: parsed.data.cost_cr,
      })
      return Response.json({ ok: true, reward }, { status: 201 })
    },
    20,
  )
}
