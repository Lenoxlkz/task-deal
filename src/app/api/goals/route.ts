/**
 * GET  /api/goals — Listar objetivos con progreso (vista v_goal_progress).
 * POST /api/goals — Crear objetivo personal.
 */
import { parseBody, withAuth } from '@/lib/api'
import { createGoal, listGoals } from '@/lib/services/goals'
import { createGoalSchema } from '@/lib/validations'

// GET lee cookies (sesión): siempre dinámico.
export const instant = false

export async function GET(req: Request) {
  return withAuth(req, async () => {
    const goals = await listGoals()
    return Response.json({ goals })
  })
}

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, createGoalSchema)
      if (!parsed.ok) return parsed.response
      const goal = await createGoal({
        title: parsed.data.title,
        description: parsed.data.description || null,
        image_url: parsed.data.image_url || null,
        target_cr: parsed.data.target_cr,
        priority: parsed.data.priority,
        target_date: parsed.data.target_date || null,
      })
      return Response.json({ ok: true, goal }, { status: 201 })
    },
    20,
  )
}
