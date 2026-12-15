/**
 * POST /api/rewards/[id]/redeem — Canjear recompensa (RPC atómica e idempotente).
 */
import { parseBody, withAuth } from '@/lib/api'
import { redeemReward } from '@/lib/services/rewards'
import { z } from 'zod'

const bodySchema = z.object({
  idempotency_key: z.string().uuid().optional(),
})

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(
    req,
    async () => {
      const { id } = await ctx.params
      const parsed = await parseBody(req, bodySchema)
      const key = parsed.ok ? parsed.data.idempotency_key : undefined
      const result = await redeemReward(id, key)
      return Response.json(result)
    },
    10,
  )
}
