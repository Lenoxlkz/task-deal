/**
 * TASK DEAL — Sesión actual (servidor)
 * ----------------------------------------------------------------------------
 * Devuelve el usuario autenticado o null. Uso típico en páginas:
 *
 *   const user = await currentUser()
 *   if (!user) redirect('/login')
 *
 * RENDIMIENTO: getClaims() valida la firma del access token contra las claves
 * públicas (JWKS) sin llamar al servidor de Auth en cada render. getUser()
 * queda como fallback: valida contra el servidor y permite refrescar la
 * sesión (el proxy ya la refresca en la vía caliente; esto cubre el resto).
 */
import { server } from './supabase/clients'

export async function currentUser(): Promise<string | null> {
  const supabase = await server()

  const { data } = await supabase.auth.getClaims()
  if (data?.claims.sub) return data.claims.sub

  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

/** Igual que currentUser() pero lanza AppError 401 (para Route Handlers). */
export async function requireUser(): Promise<string> {
  const userId = await currentUser()
  if (!userId) {
    throw new (require('./errors') as typeof import('./errors')).AppError(
      'ERR_NOT_AUTHENTICATED',
      'Debes iniciar sesión para continuar.',
      401,
    )
  }
  return userId
}
