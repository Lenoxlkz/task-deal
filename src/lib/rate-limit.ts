/**
 * TASK DEAL — Limitador de tasa por usuario (protección anti-spam)
 * ----------------------------------------------------------------------------
 * Ventana fija en memoria por proceso. Para un despliegue multi-instancia
 * (Vercel) es una mitigación best-effort: la capa dura de seguridad sigue
 * siendo la base de datos (RLS, idempotencia, constraints). Es suficiente
 * para frenar dobles clics y abuso accidental en el plan gratuito.
 */

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

/** Limpia periódicamente los buckets vencidos para no acumular memoria. */
function sweep(now: number) {
  if (buckets.size < 500) return
  for (const [key, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(key)
  }
}

export interface RateLimitResult {
  allowed: boolean
  retryAfterSec: number
  remaining: number
}

/**
 * @param key      identificador (user id o IP)
 * @param limit    máx. de peticiones por ventana
 * @param windowMs tamaño de la ventana en milisegundos
 */
export function rateLimit(key: string, limit = 30, windowMs = 60_000): RateLimitResult {
  const now = Date.now()
  sweep(now)

  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfterSec: 0, remaining: limit - 1 }
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((existing.resetAt - now) / 1000),
      remaining: 0,
    }
  }

  existing.count += 1
  return { allowed: true, retryAfterSec: 0, remaining: limit - existing.count }
}
