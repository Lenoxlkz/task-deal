/**
 * TASK DEAL — Clientes Supabase (SERVIDOR)
 * ----------------------------------------------------------------------------
 * - server(): Server Components / Route Handlers / Server Actions.
 * - admin(): service_role, SOLO para procesos internos (nunca al navegador).
 *
 * El cliente del navegador vive en ./browser.ts (separado para no arrastrar
 * `next/headers` al bundle cliente). Las claves públicas (anon) son seguras
 * en el cliente; el aislamiento real lo garantiza RLS en la base de datos.
 */
import { createBrowserClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../database.types'

export type TypedClient = SupabaseClient<Database>

/**
 * Cliente para el servidor con las cookies de la petición en curso.
 * Refresca la sesión automáticamente cuando expira.
 */
export async function server(): Promise<TypedClient> {
  // Con Cache Components: cookies() ya marca la ruta como dinámica.
  const cookieStore = await cookies()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    throw new Error(
      'Faltan NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY. Configura .env.local (ver .env.example).',
    )
  }

  return createBrowserClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options as never),
          )
        } catch {
          // Llamado desde un Server Component: el proxy ya refrescó la sesión.
        }
      },
    },
  })
}

/**
 * Cliente con service_role: BYPASA RLS. Reservado a procesos de servidor
 * (p. ej. cron de vencimientos). Jamás se envía al navegador ni se usa con
 * entrada de usuario directa.
 */
export function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY no está configurada (solo servidor).')
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
