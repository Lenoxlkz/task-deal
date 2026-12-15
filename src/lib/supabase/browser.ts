/**
 * TASK DEAL — Cliente Supabase para el NAVEGADOR
 * ----------------------------------------------------------------------------
 * Archivo separado del cliente de servidor para que los Client Components
 * nunca arrastren `next/headers` (que rompe el bundle del navegador).
 */
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '../database.types'

export type TypedClient = import('@supabase/supabase-js').SupabaseClient<Database>

function envUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) {
    throw new Error(
      'Falta NEXT_PUBLIC_SUPABASE_URL. Configura el archivo .env.local (ver .env.example).',
    )
  }
  return url
}

function envAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!key) {
    throw new Error(
      'Falta NEXT_PUBLIC_SUPABASE_ANON_KEY. Configura el archivo .env.local (ver .env.example).',
    )
  }
  return key
}

/** Cliente para el navegador (Client Components). Singleton del paquete ssr. */
export function client(): TypedClient {
  return createBrowserClient<Database>(envUrl(), envAnonKey())
}
