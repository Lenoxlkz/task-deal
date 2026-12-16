/**
 * Pruebas unitarias de la lógica de avatares (src/lib/avatar.ts):
 * firmas binarias, límites, rutas y URLs del bucket de Storage.
 */
import { describe, expect, it } from 'vitest'
import {
  AVATAR_MAX_BYTES,
  avatarExtension,
  avatarObjectPath,
  avatarPublicUrl,
  detectAvatarMime,
  managedAvatarPath,
  storageUploadError,
  validateAvatarSelection,
} from '@/lib/avatar'

// Firmas binarias reales (primeros bytes de cada formato).
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46])
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x00]) // 'GIF89a'
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x08, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50])
const TEXT = new Uint8Array([0x3c, 0x3f, 0x70, 0x68, 0x70, 0x20, 0x65, 0x63, 0x68, 0x6f])

describe('detectAvatarMime (magic bytes)', () => {
  it('detecta PNG, JPEG, GIF y WebP por su firma', () => {
    expect(detectAvatarMime(PNG)).toBe('image/png')
    expect(detectAvatarMime(JPEG)).toBe('image/jpeg')
    expect(detectAvatarMime(GIF)).toBe('image/gif')
    expect(detectAvatarMime(WEBP)).toBe('image/webp')
  })

  it('rechaza contenido que no es imagen', () => {
    expect(detectAvatarMime(TEXT)).toBeNull()
    expect(detectAvatarMime(new Uint8Array(16))).toBeNull()
  })

  it('rechaza firmas truncadas', () => {
    expect(detectAvatarMime(PNG.slice(0, 4))).toBeNull()
    expect(detectAvatarMime(WEBP.slice(0, 8))).toBeNull() // falta 'WEBP'
    expect(detectAvatarMime(new Uint8Array())).toBeNull()
  })
})

describe('validateAvatarSelection', () => {
  it('acepta un archivo de imagen dentro del límite', () => {
    const result = validateAvatarSelection({ name: 'yo.png', size: 1024 }, PNG)
    expect(result).toEqual({ ok: true, mime: 'image/png' })
  })

  it('rechaza archivos vacíos y demasiado grandes', () => {
    expect(validateAvatarSelection({ name: 'a.png', size: 0 }, PNG).ok).toBe(false)
    expect(
      validateAvatarSelection({ name: 'a.png', size: AVATAR_MAX_BYTES + 1 }, PNG).ok,
    ).toBe(false)
  })

  it('rechaza binarios que no son imagen aunque el nombre diga .png', () => {
    const result = validateAvatarSelection({ name: 'script.png', size: 512 }, TEXT)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('PNG, JPG, WebP o GIF')
  })
})

describe('rutas y URLs del bucket', () => {
  it('mapea cada MIME a su extensión correcta', () => {
    expect(avatarExtension('image/png')).toBe('png')
    expect(avatarExtension('image/jpeg')).toBe('jpg')
    expect(avatarExtension('image/webp')).toBe('webp')
    expect(avatarExtension('image/gif')).toBe('gif')
  })

  it('construye la ruta en la carpeta del usuario con timestamp', () => {
    expect(avatarObjectPath('11111111-1111-1111-1111-111111111111', 'image/gif', 1234)).toBe(
      '11111111-1111-1111-1111-111111111111/avatar-1234.gif',
    )
  })

  it('construye la URL pública y normaliza la base', () => {
    expect(avatarPublicUrl('https://ejemplo.supabase.co', 'u1/avatar-1.png')).toBe(
      'https://ejemplo.supabase.co/storage/v1/object/public/avatars/u1/avatar-1.png',
    )
    expect(avatarPublicUrl('https://ejemplo.supabase.co///', 'u1/avatar-1.png')).toContain(
      'https://ejemplo.supabase.co/storage/v1/object/public/avatars/',
    )
  })
})

describe('managedAvatarPath (limpieza del avatar anterior)', () => {
  const base = 'https://ejemplo.supabase.co'
  const user = '11111111-1111-1111-1111-111111111111'
  const url = (p: string) => avatarPublicUrl(base, p)

  it('extrae la ruta de un avatar gestionado del propio usuario', () => {
    expect(managedAvatarPath(base, url(`${user}/avatar-1.png`), user)).toBe(
      `${user}/avatar-1.png`,
    )
  })

  it('ignora URLs externas, de otros usuarios, vacías o malformadas', () => {
    expect(managedAvatarPath(base, 'https://cdn.otros.com/a.png', user)).toBeNull()
    expect(
      managedAvatarPath(base, url(`99999999-9999-9999-9999-999999999999/avatar-1.png`), user),
    ).toBeNull()
    expect(managedAvatarPath(base, null, user)).toBeNull()
    expect(managedAvatarPath(base, '', user)).toBeNull()
  })
})

describe('storageUploadError', () => {
  it('traduce los errores comunes de Storage a mensajes claros', () => {
    expect(storageUploadError({ message: 'The resource exceeded the maximum allowed size' })).toContain('5 MB')
    expect(storageUploadError({ message: 'Invalid mime type image/bmp' })).toContain('Formato')
    expect(storageUploadError({ message: 'new row violates row-level security' })).toContain('permiso')
    expect(storageUploadError(null)).toContain('No se pudo subir')
  })
})
