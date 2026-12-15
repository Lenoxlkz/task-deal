/**
 * TASK DEAL — Helpers para Route Handlers
 * ----------------------------------------------------------------------------
 * Envoltorio común: autenticación, rate-limit, validación Zod y formato
 * uniforme de errores. Cada ruta queda reducida a su lógica de negocio.
 */
import { errorResponse, AppError } from '@/lib/errors'
import { rateLimit } from '@/lib/rate-limit'
import { currentUser } from '@/lib/session'
import type { ZodType } from 'zod'

export interface RouteContext {
  userId: string
}

/**
 * Ejecuta un handler autenticado con rate-limit por usuario.
 * Si el usuario no está autenticado responde 401 sin ejecutar el handler.
 */
export async function withAuth(
  req: Request,
  handler: (ctx: RouteContext) => Promise<Response>,
  limit = 60,
): Promise<Response> {
  try {
    const userId = await currentUser()
    if (!userId) {
      throw new AppError('ERR_NOT_AUTHENTICATED', 'Debes iniciar sesión para continuar.', 401)
    }

    const rl = rateLimit(`${userId}:${new URL(req.url).pathname}`, limit)
    if (!rl.allowed) {
      return Response.json(
        { error: { code: 'RATE_LIMITED', message: 'Demasiadas peticiones; espera un momento.' } },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
      )
    }

    return await handler({ userId })
  } catch (err) {
    return errorResponse(err)
  }
}

/** Valida el cuerpo JSON con un esquema Zod o responde 422 con los detalles. */
export async function parseBody<T>(
  req: Request,
  schema: ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return {
      ok: false,
      response: Response.json(
        { error: { code: 'INVALID_JSON', message: 'Cuerpo JSON no válido.' } },
        { status: 400 },
      ),
    }
  }

  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }))
    return {
      ok: false,
      response: Response.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Revisa los campos marcados.',
            issues,
          },
        },
        { status: 422 },
      ),
    }
  }

  return { ok: true, data: parsed.data }
}
