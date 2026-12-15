/**
 * POST /api/goals/[id]/release — Retirar CR reservados de un objetivo (RPC atómica).
 */
import { parseBody, withAuth } from '@/lib/api'
import { releaseFromGoal } from '@/lib/services/goals'
import { releaseSchema } from '@/lib/validations'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(
    req,
    async () => {
      const { id } = await ctx.params
      const parsed = await parseBody(req, releaseSchema)
      if (!parsed.ok) return parsed.response
      const result = await releaseFromGoal(id, parsed.data.amount_cr, parsed.data.idempotency_key)
      return Response.json(result)
    },
    20,
  )
}
