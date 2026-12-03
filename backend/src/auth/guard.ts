// Authentication guard used by protected routes.
import type { FastifyRequest } from 'fastify'
import type { AppContext } from '../types.js'
import { UnauthorizedError } from '../common/errors.js'
import type { PublicUser } from '../types.js'
import { SESSION_COOKIE_NAME, resolveSessionUser } from './sessions.js'

// Reads the session token from the `Authorization: Bearer` header (used by
// non-browser clients such as the Tauri shell) or from the session cookie.
export function readSessionToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization
  if (header && header.toLowerCase().startsWith('bearer ')) {
    const token = header.slice(7).trim()
    return token.length > 0 ? token : null
  }
  const cookie = request.cookies?.[SESSION_COOKIE_NAME]
  return cookie && cookie.length > 0 ? cookie : null
}

export async function requireUser(
  request: FastifyRequest,
  context: AppContext,
): Promise<PublicUser> {
  const token = readSessionToken(request)
  if (!token) {
    throw new UnauthorizedError()
  }
  const user = await resolveSessionUser(context.db, context.config.authSecret, token)
  if (!user) {
    throw new UnauthorizedError()
  }
  return user
}
