/**
 * POST /api/contracts/[id]/reschedule — Reprogramar fecha límite.
 */
import { parseBody, withAuth } from '@/lib/api'
import { rescheduleContract } from '@/lib/services/contracts'
import { rescheduleSchema } from '@/lib/validations'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(
    req,
    async () => {
      const { id } = await ctx.params
      const parsed = await parseBody(req, rescheduleSchema)
      if (!parsed.ok) return parsed.response
      await rescheduleContract(id, parsed.data.deadline_at, parsed.data.reason || undefined)
      return Response.json({ ok: true })
    },
    15,
  )
}
