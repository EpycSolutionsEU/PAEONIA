// Authentication routes.
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { AppContext } from '../types.js'
import { UnauthorizedError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readEmail, readString } from '../common/validate.js'
import { readSessionToken, requireUser } from './guard.js'
import { authenticateUser, registerUser } from './service.js'
import {
  SESSION_COOKIE_NAME,
  createSession,
  destroySession,
  resolveSessionUser,
} from './sessions.js'

export function registerAuthRoutes(app: FastifyInstance, context: AppContext): void {
  const { db, config } = context

  function setSessionCookie(reply: FastifyReply, token: string, expiresAt: Date): void {
    reply.setCookie(SESSION_COOKIE_NAME, token, {
      path: '/',
      httpOnly: true,
      sameSite: config.cookieSameSite,
      secure: config.isProduction,
      expires: expiresAt,
    })
  }

  app.post('/auth/register', async (request, reply) => {
    const body = asRecord(request.body)
    const email = readEmail(body, 'email')
    const password = readString(body, 'password', { min: 8, max: 200 })
    const displayName = readString(body, 'displayName', { optional: true, max: 120 }) ?? null

    const user = await registerUser(db, { email, password, displayName })
    const session = await createSession(db, {
      userId: user.id,
      ttlDays: config.sessionTtlDays,
      authSecret: config.authSecret,
    })
    setSessionCookie(reply, session.token, session.expiresAt)
    return sendOk(reply, { user, nextStep: 'dashboard' as const }, 201)
  })

  app.post('/auth/login', async (request, reply) => {
    const body = asRecord(request.body)
    const email = readEmail(body, 'email')
    const password = readString(body, 'password', { min: 1, max: 200 })

    const user = await authenticateUser(db, { email, password })
    if (!user) {
      throw new UnauthorizedError('Email or password is incorrect.')
    }
    const session = await createSession(db, {
      userId: user.id,
      ttlDays: config.sessionTtlDays,
      authSecret: config.authSecret,
    })
    setSessionCookie(reply, session.token, session.expiresAt)
    return sendOk(reply, { user })
  })

  app.post('/auth/logout', async (request, reply) => {
    const token = readSessionToken(request)
    if (token) {
      await destroySession(db, config.authSecret, token)
    }
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' })
    return sendOk(reply, { ok: true })
  })

  app.get('/auth/session', async (request, reply) => {
    const token = readSessionToken(request)
    const user = token ? await resolveSessionUser(db, config.authSecret, token) : null
    return sendOk(reply, { authenticated: user !== null, user })
  })

  app.get('/auth/me', async (request, reply) => {
    const user = await requireUser(request, context)
    return sendOk(reply, { user })
  })
}
