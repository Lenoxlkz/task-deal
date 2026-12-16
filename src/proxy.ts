/**
 * TASK DEAL — Proxy (antes middleware, renombrado en Next.js 16)
 * ----------------------------------------------------------------------------
 * - Protege /dashboard: redirige a /login si no hay sesión.
 * - Redirige a /dashboard a usuarios autenticados que visiten /login o /registro.
 * - Refresca la sesión SOLO cuando el access token no es verificable en local.
 *
 * RENDIMIENTO: getUser() hace una petición de red al servidor de Auth en cada
 * navegación. En la vía caliente se usa getClaims(), que valida el JWT contra
 * las claves públicas (JWKS) sin salir del servidor. Solo si no hay claims
 * válidos se recurre a getUser(), que además refresca el token si expiró.
 */
import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

const PROTECTED_PREFIXES = ['/dashboard']
const AUTH_ROUTES = ['/login', '/registro', '/recuperar', '/restablecer']

/** ¿Hay alguna cookie de sesión de Supabase en la petición? */
function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((c) => c.name.startsWith('sb-'))
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const { pathname } = request.nextUrl
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))
  const isAuthRoute = AUTH_ROUTES.some((p) => pathname.startsWith(p))

  // Sin cookie de sesión no hay nada que validar ni refrescar: se evita la
  // llamada de red para visitantes anónimos (la mayoría de cargas públicas).
  if (!hasSessionCookie(request)) {
    if (isProtected) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      url.searchParams.set('redirect', pathname)
      return NextResponse.redirect(url)
    }
    return response
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  // 1) Verificación LOCAL (firma del JWT vía JWKS): sin latencia de red.
  // 2) Fallback getUser(): valida contra el servidor y, si el access token
  //    expiró, refresca la sesión escribiendo cookies en la respuesta.
  // NO envolver en try/catch: si falla la conexión con Supabase conviene fallar
  // en ruido, no dejar pasar a un usuario sin sesión.
  let userId: string | null = null
  const { data } = await supabase.auth.getClaims()
  if (data?.claims.sub) {
    userId = data.claims.sub
  } else {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    userId = user?.id ?? null
  }

  if (isProtected && !userId) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('redirect', pathname)
    return NextResponse.redirect(url)
  }

  if (isAuthRoute && userId) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    url.search = ''
    return NextResponse.redirect(url)
  }

  return response
}

export const config = {
  matcher: [
    // Todo excepto estáticos, API, imágenes y archivos públicos.
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
