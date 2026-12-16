/**
 * POST /api/pets/rename — Cambiar el nombre de la mascota.
 */
import { z } from 'zod'
import { parseBody, withAuth } from '@/lib/api'
import { renamePet } from '@/lib/services/pets'

const bodySchema = z.object({
  name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(24, 'Máximo 24 caracteres'),
})

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, bodySchema)
      if (!parsed.ok) return parsed.response
      await renamePet(parsed.data.name)
      return Response.json({ ok: true })
    },
    10,
  )
}
