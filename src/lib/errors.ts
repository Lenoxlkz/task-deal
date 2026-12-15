/**
 * TASK DEAL — Errores de aplicación
 * ----------------------------------------------------------------------------
 * Mapea los códigos ERR_* que lanzan las funciones PostgreSQL del motor
 * económico (migración 0004) a mensajes en español listos para la UI.
 * Nunca se exponen detalles internos de la base de datos al cliente.
 */

export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

/** Códigos ERR_* del motor SQL → mensaje legible + estado HTTP. */
const PG_ERROR_MAP: Record<string, { message: string; status: number }> = {
  ERR_NOT_AUTHENTICATED: { message: 'Debes iniciar sesión para continuar.', status: 401 },
  ERR_CONTRACT_NOT_FOUND: { message: 'El contrato no existe o no es tuyo.', status: 404 },
  ERR_CONTRACT_NOT_ACCEPTABLE: {
    message: 'El contrato no está en borrador o su fecha límite ya pasó.',
    status: 409,
  },
  ERR_CONTRACT_ALREADY_COMPLETED: {
    message: 'Este contrato ya fue completado y recompensado.',
    status: 409,
  },
  ERR_CONTRACT_EXPIRED: { message: 'La fecha límite del contrato ya venció.', status: 409 },
  ERR_INVALID_STATUS: {
    message: 'La acción no es válida para el estado actual del elemento.',
    status: 409,
  },
  ERR_INVALID_TRANSITION: { message: 'Cambio de estado no permitido.', status: 409 },
  ERR_STATUS_VIA_RPC: { message: 'Operación no permitida.', status: 403 },
  ERR_MILESTONES_PENDING: {
    message: 'Aún tienes hitos pendientes: complétalos antes de finalizar el contrato.',
    status: 409,
  },
  ERR_MILESTONE_NOT_FOUND: { message: 'El hito no existe o no es tuyo.', status: 404 },
  ERR_MILESTONE_COMPLETED: { message: 'El hito ya fue completado.', status: 409 },
  ERR_MILESTONE_BUDGET: {
    message: 'La recompensa del hito supera el presupuesto del contrato.',
    status: 409,
  },
  ERR_GOAL_NOT_FOUND: { message: 'El objetivo no existe o no es tuyo.', status: 404 },
  ERR_GOAL_NOT_ACTIVE: { message: 'El objetivo no admite movimientos (completado o archivado).', status: 409 },
  ERR_INSUFFICIENT_FUNDS: {
    message: 'No tienes suficientes CR disponibles para esta operación.',
    status: 422,
  },
  ERR_INSUFFICIENT_ACTIVE_ALLOCATION: {
    message: 'El objetivo no tiene tantos CR reservados.',
    status: 422,
  },
  ERR_REWARD_NOT_FOUND: { message: 'La recompensa no existe o no es tuya.', status: 404 },
  ERR_REWARD_NOT_AVAILABLE: { message: 'Esta recompensa ya fue canjeada o archivada.', status: 409 },
  ERR_INVALID_AMOUNT: { message: 'La cantidad debe ser un entero positivo.', status: 422 },
  ERR_INVALID_DIFFICULTY: { message: 'Dificultad no válida.', status: 422 },
  ERR_ZERO_TRANSACTION: { message: 'La operación no tiene efecto.', status: 422 },
  ERR_WALLET_NOT_FOUND: { message: 'No se encontró la billetera del usuario.', status: 500 },
  ERR_PROFILE_NOT_FOUND: { message: 'No se encontró el perfil del usuario.', status: 500 },
  ERR_DEADLINE_PAST: { message: 'La nueva fecha límite debe ser futura.', status: 422 },
  ERR_OPERATION_IN_PROGRESS: {
    message: 'La operación ya se está procesando; espera un momento.',
    status: 409,
  },
  ERR_FORBIDDEN: { message: 'No tienes permiso para esta operación.', status: 403 },
}

/** Convierte cualquier error en AppError con mensaje seguro para la UI. */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err

  // Errores del motor SQL: PostgreSQL incrusta el código en el mensaje.
  const raw = err instanceof Error ? err.message : String(err)
  for (const code of Object.keys(PG_ERROR_MAP)) {
    if (raw.includes(code)) {
      const mapped = PG_ERROR_MAP[code]
      return new AppError(code, mapped.message, mapped.status)
    }
  }

  // Errores de Supabase Auth con estructura conocida.
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code: string }).code
    if (code === 'email_not_confirmed') {
      return new AppError(code, 'Confirma tu correo electrónico antes de entrar.', 403)
    }
    if (code === 'invalid_credentials') {
      return new AppError(code, 'Correo o contraseña incorrectos.', 401)
    }
    if (code === 'user_already_exists') {
      return new AppError(code, 'Ya existe una cuenta con ese correo.', 409)
    }
    if (code === 'same_password') {
      return new AppError(code, 'La nueva contraseña debe ser distinta de la actual.', 422)
    }
    if (code === 'user_banned') {
      return new AppError(code, 'Esta cuenta ha sido suspendida.', 403)
    }
  }

  if (raw === 'Invalid login credentials') {
    return new AppError('invalid_credentials', 'Correo o contraseña incorrectos.', 401)
  }
  if (raw === 'User already registered') {
    return new AppError('user_already_exists', 'Ya existe una cuenta con ese correo.', 409)
  }
  if (raw === 'Email not confirmed') {
    return new AppError('email_not_confirmed', 'Confirma tu correo electrónico antes de entrar.', 403)
  }
  if (raw.includes('JWT') || raw.includes('token')) {
    return new AppError('unauthorized', 'Tu sesión expiró; inicia sesión de nuevo.', 401)
  }
  if (raw.includes('Failed to fetch') || raw.includes('fetch failed') || raw.includes('network')) {
    return new AppError(
      'network',
      'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      503,
    )
  }

  console.error('[task-deal] Error no controlado:', err)
  return new AppError('internal', 'Algo salió mal. Inténtalo de nuevo en un momento.', 500)
}

/** Cuerpo JSON de respuesta para Route Handlers. */
export function errorResponse(err: unknown): Response {
  const appErr = toAppError(err)
  return Response.json({ error: { code: appErr.code, message: appErr.message } }, {
    status: appErr.status,
  })
}
