/**
 * GET  /api/categories — Listar categorías de contratos.
 * POST /api/categories — Crear categoría.
 */
import { parseBody, withAuth } from '@/lib/api'
import { createCategory, listCategories } from '@/lib/services/contracts'
import { categorySchema } from '@/lib/validations'

// GET lee cookies (sesión): siempre dinámico.
export const instant = false

export async function GET(req: Request) {
  return withAuth(req, async () => {
    const categories = await listCategories()
    return Response.json({ categories })
  })
}

export async function POST(req: Request) {
  return withAuth(
    req,
    async () => {
      const parsed = await parseBody(req, categorySchema)
      if (!parsed.ok) return parsed.response
      const category = await createCategory({
        name: parsed.data.name,
        color: parsed.data.color,
        icon: parsed.data.icon || undefined,
      })
      return Response.json({ ok: true, category }, { status: 201 })
    },
    20,
  )
}
