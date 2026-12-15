/**
 * Pruebas unitarias del mapeo de errores ERR_* → mensajes de UI.
 */
import { describe, expect, it } from 'vitest'
import { toAppError, AppError } from '@/lib/errors'

describe('toAppError', () => {
  it('mapea códigos ERR_* embebidos en mensajes de PostgreSQL', () => {
    const err = toAppError(new Error('failed: ERR_INSUFFICIENT_FUNDS'))
    expect(err).toBeInstanceOf(AppError)
    expect(err.message).toContain('No tienes suficientes CR')
    expect(err.status).toBe(422)
  })

  it('ERR_CONTRACT_ALREADY_COMPLETED → 409', () => {
    const err = toAppError(new Error('ERR_CONTRACT_ALREADY_COMPLETED'))
    expect(err.status).toBe(409)
    expect(err.message).toContain('ya fue completado')
  })

  it('ERR_NOT_AUTHENTICATED → 401', () => {
    expect(toAppError(new Error('ERR_NOT_AUTHENTICATED')).status).toBe(401)
  })

  it('credenciales inválidas de Supabase Auth', () => {
    const err = toAppError(new Error('Invalid login credentials'))
    expect(err.status).toBe(401)
    expect(err.message).toContain('incorrectos')
  })

  it('usuario duplicado', () => {
    const err = toAppError(new Error('User already registered'))
    expect(err.status).toBe(409)
  })

  it('errores con estructura {code} de supabase', () => {
    const err = toAppError({ code: 'email_not_confirmed', message: 'x' })
    expect(err.status).toBe(403)
    expect(err.message).toContain('Confirma tu correo')
  })

  it('error desconocido → 500 genérico sin filtrar internals', () => {
    const err = toAppError(new Error('secret internal stack trace'))
    expect(err.status).toBe(500)
    expect(err.message).not.toContain('secret')
    expect(err.code).toBe('internal')
  })

  it('deja pasar AppError tal cual', () => {
    const original = new AppError('X', 'mensaje', 418)
    expect(toAppError(original)).toBe(original)
  })
})
