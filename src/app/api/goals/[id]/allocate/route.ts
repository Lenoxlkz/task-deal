/**
 * POST /api/goals/[id]/allocate — Reservar CR en un objetivo (RPC atómica).
 */
import { parseBody, withAuth } from '@/lib/api'
import { allocateToGoal } from '@/lib/services/goals'
import { allocateSchema } from '@/lib/validations'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(
    req,
    async () => {
      const { id } = await ctx.params
      const parsed = await parseBody(req, allocateSchema)
      if (!parsed.ok) return parsed.response
      const result = await allocateToGoal(id, parsed.data.amount_cr, parsed.data.idempotency_key)
      return Response.json(result)
    },
    20,
  )
}
