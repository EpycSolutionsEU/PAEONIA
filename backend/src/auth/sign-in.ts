// Sign-in side effects shared by every flow that ends in an authenticated
// session (password login, federated login, passkey login, registration).
//
// Keeping the cookie attributes and the notification email in one place avoids
// divergence between the individual sign-in flows.
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { AppContext, PublicUser } from '../types.js'
import { renderNewSignIn } from './emails.js'
import { SESSION_COOKIE_NAME, createSession } from './sessions.js'

export function clientUserAgent(request: FastifyRequest): string | null {
  const value = request.headers['user-agent']
  return typeof value === 'string' && value.length > 0 ? value.slice(0, 400) : null
}

export function setSessionCookie(
  context: AppContext,
  reply: FastifyReply,
  token: string,
  expiresAt: Date,
): void {
  reply.setCookie(SESSION_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    sameSite: context.config.cookieSameSite,
    secure: context.config.isProduction,
    expires: expiresAt,
  })
}

// Creates a session, sets the cookie and (best effort) notifies the user of a
// new sign-in. A failed notification must never block a valid sign-in.
export async function establishSession(
  context: AppContext,
  request: FastifyRequest,
  reply: FastifyReply,
  user: PublicUser,
): Promise<void> {
  const { db, config, mailer } = context
  const session = await createSession(db, {
    userId: user.id,
    ttlDays: config.sessionTtlDays,
    authSecret: config.authSecret,
    userAgent: clientUserAgent(request),
    ipAddress: request.ip,
  })
  setSessionCookie(context, reply, session.token, session.expiresAt)
  if (user.emailVerified) {
    const rendered = renderNewSignIn({
      displayName: user.displayName,
      time: new Date().toISOString(),
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    try {
      await mailer.send({ to: user.email, subject: rendered.subject, text: rendered.text })
    } catch {
      // A failed notification must never block a valid sign-in.
    }
  }
}
