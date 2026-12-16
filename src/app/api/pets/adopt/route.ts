/**
 * POST /api/pets/adopt — Adoptar una mascota (RPC atómica).
 */
import { z } from 'zod'
import { parseBody, withAuth } from '@/lib/api'
import { adoptPet } from '@/lib/services/pets'

const bodySchema = z.object({
  species_key: z.string().min(1).max(32),
  name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(24, 'Máximo 24 caracteres'),
})

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, bodySchema)
      if (!parsed.ok) return parsed.response
      await adoptPet(parsed.data.species_key, parsed.data.name)
      return Response.json({ ok: true })
    },
    5,
  )
}
