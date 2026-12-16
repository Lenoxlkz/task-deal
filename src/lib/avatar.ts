/**
 * TASK DEAL — Avatares (Supabase Storage)
 * ----------------------------------------------------------------------------
 * Reglas del bucket público 'avatars' (migración 0007):
 *   * Formatos: PNG, JPEG, WebP y GIF (animado incluido) · máximo 5 MB.
 *   * Ruta: {userId}/avatar-<epoch_ms>.<ext> → cada cambio es una URL nueva
 *     y la caché del CDN nunca sirve el avatar anterior.
 *   * Defensa en profundidad: aquí se valida tamaño + firma binaria real del
 *     archivo (magic bytes), y el servicio de Storage vuelve a aplicar los
 *     límites de tamaño y MIME del bucket en cada subida.
 *
 * El MIME se toma SIEMPRE de la firma binaria detectada, nunca del
 * Content-Type que declara el navegador: un archivo renombrado se sube con
 * su tipo real o no se sube.
 */

export const AVATAR_BUCKET = 'avatars'
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024 // 5 MB, igual que el bucket

export const AVATAR_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const
export type AvatarMime = (typeof AVATAR_MIME_TYPES)[number]

const EXTENSIONS: Record<AvatarMime, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

/** Firma PNG: 89 50 4E 47 0D 0A 1A 0A · JPEG: FF D8 FF · GIF: 'GIF8' · WebP: 'RIFF'…'WEBP'. */
export function detectAvatarMime(bytes: Uint8Array): AvatarMime | null {
  const is = (offset: number, ...sig: number[]) =>
    bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b)

  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (is(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (is(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif'
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  return null
}

export function avatarExtension(mime: AvatarMime): string {
  return EXTENSIONS[mime]
}

/** Ruta del objeto dentro del bucket: carpeta propia + timestamp anti-caché. */
export function avatarObjectPath(userId: string, mime: AvatarMime, now = Date.now()): string {
  return `${userId}/avatar-${now}.${avatarExtension(mime)}`
}

/** URL pública (CDN) de un objeto del bucket de avatares. */
export function avatarPublicUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${AVATAR_BUCKET}/${path}`
}

/**
 * Extrae la ruta del objeto si `url` es un avatar gestionado (subido a
 * nuestro bucket, en la carpeta del propio usuario). Se usa para limpiar el
 * archivo anterior al reemplazar el avatar; devuelve null para URLs externas
 * o de otros usuarios (que no se tocan).
 */
export function managedAvatarPath(
  baseUrl: string,
  url: string | null | undefined,
  userId: string,
): string | null {
  if (!url) return null
  const prefix = `${baseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${AVATAR_BUCKET}/`
  if (!url.startsWith(prefix)) return null
  let path: string
  try {
    path = decodeURIComponent(url.slice(prefix.length))
  } catch {
    return null
  }
  // Ruta completa del objeto (incluye la carpeta del usuario): es lo que
  // espera storage.remove(). Solo se devuelven objetos de la carpeta propia.
  return path.startsWith(`${userId}/`) ? path : null
}

export type AvatarValidation =
  | { ok: true; mime: AvatarMime }
  | { ok: false; error: string }

/**
 * Valida el archivo elegido: tamaño máximo, y firma binaria real (los
 * primeros bytes bastan para PNG/JPEG/GIF/WebP). Devuelve el MIME detectado
 * (fuente de verdad para la subida) o un mensaje de error listo para mostrar.
 */
export function validateAvatarSelection(
  file: { name: string; size: number },
  bytes: Uint8Array,
): AvatarValidation {
  if (file.size <= 0) {
    return { ok: false, error: 'El archivo está vacío' }
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return { ok: false, error: 'El archivo supera los 5 MB' }
  }
  const mime = detectAvatarMime(bytes)
  if (!mime) {
    return {
      ok: false,
      error: 'No parece una imagen válida. Usa PNG, JPG, WebP o GIF.',
    }
  }
  return { ok: true, mime }
}

/** Traduce los errores comunes del servicio de Storage a mensajes claros. */
export function storageUploadError(error: { message: string } | null | undefined): string {
  const message = (error?.message ?? '').toLowerCase()
  if (message.includes('exceed') && message.includes('size')) {
    return 'El archivo supera los 5 MB del bucket'
  }
  if (message.includes('mime') || message.includes('content-type')) {
    return 'Formato no permitido: PNG, JPG, WebP o GIF'
  }
  if (message.includes('row-level security') || message.includes('policy')) {
    return 'No tienes permiso para subir este archivo'
  }
  return 'No se pudo subir el avatar. Inténtalo de nuevo.'
}
