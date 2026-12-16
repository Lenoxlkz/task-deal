/**
 * POST /api/collection/open — Abrir un cofre (RPC atómica e idempotente).
 */
import { parseBody, withAuth } from '@/lib/api'
import { openChest } from '@/lib/services/collection'
import { z } from 'zod'

const bodySchema = z.object({
  idempotency_key: z.string().uuid().optional(),
})

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, bodySchema)
      const key = parsed.ok ? parsed.data.idempotency_key : undefined
      const result = await openChest(key)
      return Response.json(result)
    },
    10,
  )
}
