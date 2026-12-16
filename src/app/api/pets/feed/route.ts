/**
 * POST /api/pets/feed — Dar de comer a la mascota (RPC atómica, gasta CR).
 */
import { z } from 'zod'
import { parseBody, withAuth } from '@/lib/api'
import { feedPet } from '@/lib/services/pets'

const bodySchema = z.object({
  idempotency_key: z.string().uuid().optional(),
})

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, bodySchema)
      if (!parsed.ok) return parsed.response
      const cost = await feedPet(parsed.data.idempotency_key)
      return Response.json({ ok: true, cost })
    },
    5,
  )
}
