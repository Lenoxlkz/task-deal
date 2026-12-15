/**
 * POST /api/contracts/[id]/archive — Archivar/desarchivar un contrato.
 */
import { parseBody, withAuth } from '@/lib/api'
import { archiveContract } from '@/lib/services/contracts'
import { z } from 'zod'

const bodySchema = z.object({ archived: z.boolean() })

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withAuth(req, async () => {
    const { id } = await ctx.params
    const parsed = await parseBody(req, bodySchema)
    if (!parsed.ok) return parsed.response
    await archiveContract(id, parsed.data.archived)
    return Response.json({ ok: true })
  })
}
