// Authentication routes.
//
// Covers registration, login (including the second-factor challenge), email
// verification, password reset/change, email change, session/device management
// and passkeys. The route layer only validates input, applies rate limits and
// translates service results into the uniform HTTP envelope; all security
// decisions live in the `auth/*` modules.
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import type { AppContext } from '../types.js'
import type { PublicUser } from '../types.js'
import {
  ConflictError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
} from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readBoolean, readEmail, readString } from '../common/validate.js'
import { readSessionToken, requireUser } from './guard.js'
import { clientUserAgent, establishSession } from './sign-in.js'
import { ensureFounderAccess, getUserAccess } from './permissions.js'
import { normaliseCountry, normaliseCurrency, normaliseTimezone } from './profile.js'
import {
  authenticateUser,
  changeEmail,
  changePassword,
  findPublicUserById,
  findUserByEmail,
  markEmailVerified,
  recordAuthEvent,
  registerUser,
  replacePassword,
  verifyUserPassword,
} from './service.js'
import {
  SESSION_COOKIE_NAME,
  destroySession,
  listSessions,
  resolveSessionUser,
  revokeAllSessions,
  revokeOtherSessions,
  revokeSession,
  setSessionLabel,
} from './sessions.js'
import {
  consumeAuthTokenById,
  createAuthToken,
  createUserCodeToken,
  deleteAuthTokens,
  findAuthToken,
  findUserCodeToken,
  incrementAuthTokenAttempts,
} from './tokens.js'
import {
  activateTotp,
  beginTotpSetup,
  consumeBackupCode,
  createEmailOtpCode,
  disableTotp,
  getTwoFactorStatus,
  regenerateBackupCodes,
  requiresSecondFactor,
  setEmailOtpEnabled,
  setPreferredMethod,
  verifyTotpForUser,
  type SecondFactorMethod,
  type TwoFactorStatus,
} from './two-factor.js'
import {
  createAuthenticationOptions,
  createRegistrationOptions,
  deletePasskey,
  listPasskeys,
  purgeExpiredChallenges,
  renamePasskey,
  verifyAuthentication,
  verifyRegistration,
} from './webauthn.js'
import {
  renderEmailChange,
  renderEmailOtp,
  renderEmailVerification,
  renderPasswordReset,
} from './emails.js'

// The number of wrong second-factor codes tolerated before a challenge is
// invalidated.
const MAX_CHALLENGE_ATTEMPTS = 5

export function registerAuthRoutes(app: FastifyInstance, context: AppContext): void {
  const { db, config, mailer, rateLimiter } = context

  function limit(name: string, request: FastifyRequest): void {
    const result = rateLimiter.consume(`${name}:${request.ip}`)
    if (!result.allowed) {
      throw new TooManyRequestsError(undefined, result.retryAfterSeconds)
    }
  }

  function maskEmail(email: string): string {
    const [local = '', domain = ''] = email.split('@')
    const visible = local.slice(0, 1)
    return `${visible}${'*'.repeat(Math.max(1, local.length - 1))}@${domain}`
  }

  function enabledMethods(status: TwoFactorStatus): SecondFactorMethod[] {
    const methods: SecondFactorMethod[] = []
    if (status.totpEnabled) {
      methods.push('totp')
    }
    if (status.emailOtpEnabled) {
      methods.push('email')
    }
    return methods
  }

  async function issueEmailVerification(user: PublicUser): Promise<void> {
    await deleteAuthTokens(db, user.id, 'email_verification')
    const token = await createAuthToken(db, {
      userId: user.id,
      type: 'email_verification',
      ttlMs: config.tokenTtl.emailVerificationHours * 60 * 60 * 1000,
      secret: config.authSecret,
    })
    const verifyUrl = `${config.appBaseUrl}/verify-email?token=${encodeURIComponent(token.token)}`
    const rendered = renderEmailVerification({
      displayName: user.displayName,
      verifyUrl,
      expiresHours: config.tokenTtl.emailVerificationHours,
    })
    await mailer.send({ to: user.email, subject: rendered.subject, text: rendered.text })
  }

  // Reads an optional text field and turns a blank value into `null` so an
  // omitted field and an intentionally cleared one are stored identically.
  function readOptionalText(record: Record<string, unknown>, key: string, max: number): string | null {
    const value = readString(record, key, { optional: true, max })
    return value !== undefined && value.length > 0 ? value : null
  }

  // --- Registration and login -------------------------------------------------

  app.post('/auth/register', async (request, reply) => {
    limit('register', request)
    const body = asRecord(request.body)
    const email = readEmail(body, 'email')
    const password = readString(body, 'password', { min: 8, max: 200 })
    const displayName = readOptionalText(body, 'displayName', 120)
    const firstName = readOptionalText(body, 'firstName', 120)
    const lastName = readOptionalText(body, 'lastName', 120)
    const locale = readOptionalText(body, 'locale', 35)
    const country = normaliseCountry(readOptionalText(body, 'country', 2)) ?? null
    const currency = normaliseCurrency(readOptionalText(body, 'currency', 3)) ?? null
    const timezone = normaliseTimezone(readOptionalText(body, 'timezone', 64)) ?? null

    const syncOptIn = readBoolean(body, 'syncOptIn', { optional: true }) ?? false
    const multiDeviceSync = readBoolean(body, 'multiDeviceSync', { optional: true }) ?? false

    // The guided registration ends with an explicit agreement to the terms of
    // use and the privacy notice; the account is only created once both hold.
    const acceptTerms = readBoolean(body, 'acceptTerms', { optional: true }) ?? false
    const acceptPrivacy = readBoolean(body, 'acceptPrivacy', { optional: true }) ?? false
    const productUpdatesOptIn = readBoolean(body, 'productUpdatesOptIn', { optional: true }) ?? false
    if (!acceptTerms || !acceptPrivacy) {
      throw new ValidationError('The terms of use and the privacy notice must be accepted.')
    }

    const user = await registerUser(db, {
      email,
      password,
      displayName,
      firstName,
      lastName,
      locale,
      country,
      currency,
      timezone,
      cloudPreferences: { syncOptIn, multiDeviceSync: syncOptIn && multiDeviceSync },
      consent: { termsAccepted: true, privacyAccepted: true, productUpdatesOptIn },
    })
    // Every account receives the default role; the first account and any
    // bootstrap email also receive the administrator role.
    await ensureFounderAccess(db, {
      userId: user.id,
      email: user.email,
      bootstrapAdminEmails: config.bootstrapAdminEmails,
    })
    let emailVerificationSent = false
    try {
      await issueEmailVerification(user)
      emailVerificationSent = true
    } catch {
      // Registration succeeds even when the verification email cannot be sent;
      // the user can request a new one.
    }
    await establishSession(context, request, reply, user)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'register',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { user, nextStep: 'dashboard' as const, emailVerificationSent }, 201)
  })

  app.post('/auth/login', async (request, reply) => {
    limit('login', request)
    const body = asRecord(request.body)
    const email = readEmail(body, 'email')
    const password = readString(body, 'password', { min: 1, max: 200 })

    const user = await authenticateUser(db, { email, password })
    if (!user) {
      await recordAuthEvent(db, {
        userId: null,
        type: 'login_failed',
        ipAddress: request.ip,
        userAgent: clientUserAgent(request),
        metadata: { email },
      })
      throw new UnauthorizedError('Email or password is incorrect.')
    }

    const status = await getTwoFactorStatus(db, user.id)
    if (await requiresSecondFactor(db, user.id)) {
      await deleteAuthTokens(db, user.id, 'two_factor_challenge')
      const challenge = await createAuthToken(db, {
        userId: user.id,
        type: 'two_factor_challenge',
        ttlMs: config.tokenTtl.twoFactorChallengeMinutes * 60 * 1000,
        secret: config.authSecret,
      })
      return sendOk(reply, {
        mfaRequired: true as const,
        challengeToken: challenge.token,
        methods: enabledMethods(status),
        passkeys: status.passkeys,
      })
    }

    await establishSession(context, request, reply, user)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'login',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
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

  app.post('/auth/logout/all', async (request, reply) => {
    const user = await requireUser(request, context)
    const revoked = await revokeAllSessions(db, user.id)
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' })
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'logout_all',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true, revoked })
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

  // Effective roles and permissions of the signed-in user. The frontend uses
  // this to decide whether the administration area may be shown.
  app.get('/auth/access', async (request, reply) => {
    const user = await requireUser(request, context)
    const access = await getUserAccess(db, user.id)
    return sendOk(reply, { access })
  })

  // --- Email verification -----------------------------------------------------

  app.post('/auth/email/verify', async (request, reply) => {
    const body = asRecord(request.body)
    const token = readString(body, 'token', { min: 10, max: 400 })
    const record = await findAuthToken(db, {
      token,
      type: 'email_verification',
      secret: config.authSecret,
    })
    if (!record || !(await consumeAuthTokenById(db, record.id))) {
      throw new ValidationError('This verification link is invalid or has expired.')
    }
    await markEmailVerified(db, record.user_id)
    const user = await findPublicUserById(db, record.user_id)
    await recordAuthEvent(db, {
      userId: record.user_id,
      type: 'email_verified',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true, user })
  })

  app.post('/auth/email/verify/resend', async (request, reply) => {
    limit('email_verify_resend', request)
    const user = await requireUser(request, context)
    if (user.emailVerified) {
      return sendOk(reply, { ok: true, alreadyVerified: true })
    }
    await issueEmailVerification(user)
    return sendOk(reply, { ok: true, alreadyVerified: false })
  })

  // --- Password reset and change ---------------------------------------------

  app.post('/auth/password/forgot', async (request, reply) => {
    limit('password_forgot', request)
    const body = asRecord(request.body)
    const email = readEmail(body, 'email')
    const user = await findUserByEmail(db, email)
    // Always answer the same way to avoid revealing whether an account exists.
    if (user) {
      const token = await createAuthToken(db, {
        userId: user.id,
        type: 'password_reset',
        ttlMs: config.tokenTtl.passwordResetMinutes * 60 * 1000,
        secret: config.authSecret,
      })
      const resetUrl = `${config.appBaseUrl}/reset-password?token=${encodeURIComponent(token.token)}`
      const rendered = renderPasswordReset({
        displayName: user.displayName,
        resetUrl,
        expiresMinutes: config.tokenTtl.passwordResetMinutes,
      })
      try {
        await mailer.send({ to: user.email, subject: rendered.subject, text: rendered.text })
      } catch {
        // Never surface delivery failures; that would leak account existence.
      }
      await recordAuthEvent(db, {
        userId: user.id,
        type: 'password_reset_requested',
        ipAddress: request.ip,
        userAgent: clientUserAgent(request),
      })
    }
    return sendOk(reply, { ok: true })
  })

  app.post('/auth/password/reset', async (request, reply) => {
    limit('password_reset', request)
    const body = asRecord(request.body)
    const token = readString(body, 'token', { min: 10, max: 400 })
    const password = readString(body, 'password', { min: 8, max: 200 })
    const record = await findAuthToken(db, {
      token,
      type: 'password_reset',
      secret: config.authSecret,
    })
    if (!record || !(await consumeAuthTokenById(db, record.id))) {
      throw new ValidationError('This reset link is invalid or has expired.')
    }
    await replacePassword(db, { userId: record.user_id, newPassword: password })
    await revokeAllSessions(db, record.user_id)
    await recordAuthEvent(db, {
      userId: record.user_id,
      type: 'password_reset',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true })
  })

  app.post('/auth/password/change', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const currentPassword = readString(body, 'currentPassword', { min: 1, max: 200 })
    const newPassword = readString(body, 'newPassword', { min: 8, max: 200 })
    const changed = await changePassword(db, {
      userId: user.id,
      currentPassword,
      newPassword,
    })
    if (!changed) {
      throw new ValidationError('The current password is incorrect.')
    }
    // Keep the current device signed in and sign out all others.
    const token = readSessionToken(request)
    if (token) {
      await revokeOtherSessions(db, user.id, config.authSecret, token)
    }
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'password_changed',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true })
  })

  // --- Email address change ---------------------------------------------------

  app.post('/auth/email/change', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const newEmail = readEmail(body, 'email')
    const password = readString(body, 'password', { min: 1, max: 200 })
    if (!(await verifyUserPassword(db, user.id, password))) {
      throw new ValidationError('The password is incorrect.')
    }
    if (newEmail === user.email) {
      throw new ValidationError('The new email address is already in use.')
    }
    const existing = await findUserByEmail(db, newEmail)
    if (existing && existing.id !== user.id) {
      throw new ConflictError('An account with this email already exists.')
    }
    await deleteAuthTokens(db, user.id, 'email_change')
    const token = await createAuthToken(db, {
      userId: user.id,
      type: 'email_change',
      ttlMs: config.tokenTtl.emailVerificationHours * 60 * 60 * 1000,
      secret: config.authSecret,
      target: newEmail,
    })
    const confirmUrl = `${config.appBaseUrl}/confirm-email?token=${encodeURIComponent(token.token)}`
    const rendered = renderEmailChange({
      displayName: user.displayName,
      newEmail,
      confirmUrl,
      expiresHours: config.tokenTtl.emailVerificationHours,
    })
    await mailer.send({ to: newEmail, subject: rendered.subject, text: rendered.text })
    return sendOk(reply, { ok: true, pendingEmail: newEmail })
  })

  app.post('/auth/email/change/confirm', async (request, reply) => {
    const body = asRecord(request.body)
    const token = readString(body, 'token', { min: 10, max: 400 })
    const record = await findAuthToken(db, {
      token,
      type: 'email_change',
      secret: config.authSecret,
    })
    if (!record || !record.target || !(await consumeAuthTokenById(db, record.id))) {
      throw new ValidationError('This confirmation link is invalid or has expired.')
    }
    const updated = await changeEmail(db, { userId: record.user_id, email: record.target })
    await markEmailVerified(db, record.user_id)
    await recordAuthEvent(db, {
      userId: record.user_id,
      type: 'email_changed',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true, user: { ...updated, emailVerified: true } })
  })

  // --- Two-factor authentication (management) ---------------------------------

  app.get('/auth/2fa', async (request, reply) => {
    const user = await requireUser(request, context)
    const status = await getTwoFactorStatus(db, user.id)
    return sendOk(reply, { status })
  })

  app.post('/auth/2fa/totp/setup', async (request, reply) => {
    const user = await requireUser(request, context)
    const setup = await beginTotpSetup(db, {
      userId: user.id,
      authSecret: config.authSecret,
      accountName: user.email,
      issuer: config.webauthn.rpName,
    })
    return sendOk(reply, { secret: setup.secret, otpauthUri: setup.otpauthUri })
  })

  app.post('/auth/2fa/totp/activate', async (request, reply) => {
    limit('totp_activate', request)
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const code = readString(body, 'code', { min: 6, max: 8 })
    const result = await activateTotp(db, {
      userId: user.id,
      authSecret: config.authSecret,
      code,
    })
    if (!result.ok) {
      throw new ValidationError('The code is not valid. Please try again.')
    }
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'totp_enabled',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true, backupCodes: result.backupCodes })
  })

  app.post('/auth/2fa/totp/disable', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const password = readString(body, 'password', { min: 1, max: 200 })
    if (!(await verifyUserPassword(db, user.id, password))) {
      throw new ValidationError('The password is incorrect.')
    }
    await disableTotp(db, user.id)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'totp_disabled',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    const status = await getTwoFactorStatus(db, user.id)
    return sendOk(reply, { ok: true, status })
  })

  app.post('/auth/2fa/email', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const enabled = readBoolean(body, 'enabled')
    const password = readString(body, 'password', { min: 1, max: 200 })
    if (!(await verifyUserPassword(db, user.id, password))) {
      throw new ValidationError('The password is incorrect.')
    }
    await setEmailOtpEnabled(db, user.id, enabled)
    await recordAuthEvent(db, {
      userId: user.id,
      type: enabled ? 'email_otp_enabled' : 'email_otp_disabled',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    const status = await getTwoFactorStatus(db, user.id)
    return sendOk(reply, { ok: true, status })
  })

  app.post('/auth/2fa/backup-codes', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const password = readString(body, 'password', { min: 1, max: 200 })
    if (!(await verifyUserPassword(db, user.id, password))) {
      throw new ValidationError('The password is incorrect.')
    }
    const codes = await regenerateBackupCodes(db, user.id, config.authSecret)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'backup_codes_regenerated',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { backupCodes: codes })
  })

  app.post('/auth/2fa/preferred', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const raw = readString(body, 'method', { optional: true, max: 16 })
    let method: SecondFactorMethod | null = null
    if (raw === 'totp' || raw === 'email') {
      method = raw
    } else if (raw !== undefined && raw !== 'none') {
      throw new ValidationError('"method" must be one of "totp", "email" or "none".')
    }
    await setPreferredMethod(db, user.id, method)
    const status = await getTwoFactorStatus(db, user.id)
    return sendOk(reply, { ok: true, status })
  })

  // --- Two-factor authentication (login challenge) ----------------------------

  async function resolveChallenge(challengeToken: string): Promise<{ id: string; userId: string }> {
    const record = await findAuthToken(db, {
      token: challengeToken,
      type: 'two_factor_challenge',
      secret: config.authSecret,
    })
    if (!record) {
      throw new UnauthorizedError('The verification session has expired. Please sign in again.')
    }
    return { id: record.id, userId: record.user_id }
  }

  app.post('/auth/2fa/email/send', async (request, reply) => {
    limit('2fa_email_send', request)
    const body = asRecord(request.body)
    const challengeToken = readString(body, 'challengeToken', { min: 10, max: 400 })
    const challenge = await resolveChallenge(challengeToken)
    const user = await findPublicUserById(db, challenge.userId)
    if (!user) {
      throw new UnauthorizedError()
    }
    const code = createEmailOtpCode()
    await deleteAuthTokens(db, user.id, 'two_factor_email')
    await createUserCodeToken(db, {
      userId: user.id,
      type: 'two_factor_email',
      code,
      ttlMs: config.tokenTtl.emailOtpMinutes * 60 * 1000,
      secret: config.authSecret,
    })
    const rendered = renderEmailOtp({
      code,
      expiresMinutes: config.tokenTtl.emailOtpMinutes,
    })
    await mailer.send({ to: user.email, subject: rendered.subject, text: rendered.text })
    return sendOk(reply, { ok: true, sentTo: maskEmail(user.email) })
  })

  app.post('/auth/2fa/challenge', async (request, reply) => {
    limit('2fa_challenge', request)
    const body = asRecord(request.body)
    const challengeToken = readString(body, 'challengeToken', { min: 10, max: 400 })
    const code = readString(body, 'code', { min: 6, max: 20 })
    const requestedMethod = readString(body, 'method', { optional: true, max: 16 })
    const challenge = await resolveChallenge(challengeToken)

    const status = await getTwoFactorStatus(db, challenge.userId)
    let method: SecondFactorMethod | 'backup'
    if (requestedMethod === 'totp' || requestedMethod === 'email' || requestedMethod === 'backup') {
      method = requestedMethod
    } else if (status.totpEnabled) {
      method = 'totp'
    } else if (status.emailOtpEnabled) {
      method = 'email'
    } else {
      method = 'backup'
    }

    let verified: boolean
    if (method === 'totp') {
      verified = await verifyTotpForUser(db, {
        userId: challenge.userId,
        authSecret: config.authSecret,
        code,
      })
    } else if (method === 'email') {
      const record = await findUserCodeToken(db, {
        userId: challenge.userId,
        type: 'two_factor_email',
        code,
        secret: config.authSecret,
      })
      verified = record ? await consumeAuthTokenById(db, record.id) : false
    } else {
      verified = await consumeBackupCode(db, {
        userId: challenge.userId,
        authSecret: config.authSecret,
        code,
      })
    }

    if (!verified) {
      const attempts = await incrementAuthTokenAttempts(db, challenge.id)
      if (attempts >= MAX_CHALLENGE_ATTEMPTS) {
        await consumeAuthTokenById(db, challenge.id)
      }
      await recordAuthEvent(db, {
        userId: challenge.userId,
        type: 'two_factor_failed',
        ipAddress: request.ip,
        userAgent: clientUserAgent(request),
        metadata: { method },
      })
      throw new UnauthorizedError('The code is not valid.')
    }

    await consumeAuthTokenById(db, challenge.id)
    const user = await findPublicUserById(db, challenge.userId)
    if (!user) {
      throw new UnauthorizedError()
    }
    await establishSession(context, request, reply, user)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'login_2fa',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
      metadata: { method },
    })
    return sendOk(reply, { user })
  })

  // --- Passkeys (WebAuthn) ----------------------------------------------------

  app.get('/auth/passkeys', async (request, reply) => {
    const user = await requireUser(request, context)
    const passkeys = await listPasskeys(db, user.id)
    return sendOk(reply, { passkeys })
  })

  app.post('/auth/passkeys/options', async (request, reply) => {
    const user = await requireUser(request, context)
    await purgeExpiredChallenges(db)
    const result = await createRegistrationOptions(db, {
      userId: user.id,
      rpId: config.webauthn.rpId,
      rpName: config.webauthn.rpName,
      userName: user.email,
      userDisplayName: user.displayName,
    })
    return sendOk(reply, { challengeId: result.challengeId, options: result.options })
  })

  app.post('/auth/passkeys', async (request, reply) => {
    limit('passkey_register', request)
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const challengeId = readString(body, 'challengeId', { min: 10, max: 100 })
    const name = readString(body, 'name', { optional: true, max: 120 }) ?? null
    const response = readWebAuthnResponse<RegistrationResponseJSON>(body, 'response')
    const result = await verifyRegistration(db, {
      challengeId,
      response,
      expectedOrigin: config.webauthn.origin,
      expectedRPID: config.webauthn.rpId,
      name,
    })
    if (!result.ok) {
      throw new ValidationError('The passkey could not be registered.')
    }
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'passkey_added',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    const passkeys = await listPasskeys(db, user.id)
    return sendOk(reply, { ok: true, passkeys }, 201)
  })

  app.patch('/auth/passkeys/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)
    const name = readString(body, 'name', { min: 1, max: 120 })
    if (!(await renamePasskey(db, user.id, id, name))) {
      throw new NotFoundError('The passkey was not found.')
    }
    return sendOk(reply, { ok: true })
  })

  app.delete('/auth/passkeys/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    if (!(await deletePasskey(db, user.id, id))) {
      throw new NotFoundError('The passkey was not found.')
    }
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'passkey_removed',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true })
  })

  app.post('/auth/passkeys/login/options', async (request, reply) => {
    limit('passkey_login_options', request)
    const body = asRecord(request.body ?? {})
    const email = readEmail(body, 'email')
    const user = await findUserByEmail(db, email)
    await purgeExpiredChallenges(db)
    const result = await createAuthenticationOptions(db, {
      rpId: config.webauthn.rpId,
      userId: user ? user.id : null,
    })
    return sendOk(reply, { challengeId: result.challengeId, options: result.options })
  })

  app.post('/auth/passkeys/login', async (request, reply) => {
    limit('passkey_login', request)
    const body = asRecord(request.body)
    const challengeId = readString(body, 'challengeId', { min: 10, max: 100 })
    const response = readWebAuthnResponse<AuthenticationResponseJSON>(body, 'response')
    const result = await verifyAuthentication(db, {
      challengeId,
      response,
      expectedOrigin: config.webauthn.origin,
      expectedRPID: config.webauthn.rpId,
    })
    if (!result.ok || !result.userId) {
      throw new UnauthorizedError('The passkey could not be verified.')
    }
    const user = await findPublicUserById(db, result.userId)
    if (!user) {
      throw new UnauthorizedError()
    }
    await establishSession(context, request, reply, user)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'login_passkey',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { user })
  })

  // --- Sessions and devices ---------------------------------------------------

  app.get('/auth/sessions', async (request, reply) => {
    const user = await requireUser(request, context)
    const token = readSessionToken(request)
    const sessions = await listSessions(db, user.id, config.authSecret, token)
    return sendOk(reply, { sessions })
  })

  app.delete('/auth/sessions/others', async (request, reply) => {
    const user = await requireUser(request, context)
    const token = readSessionToken(request)
    if (!token) {
      throw new UnauthorizedError()
    }
    const revoked = await revokeOtherSessions(db, user.id, config.authSecret, token)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'sessions_revoked_others',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, { ok: true, revoked })
  })

  app.patch('/auth/sessions/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)
    const label = readString(body, 'label', { optional: true, max: 120 }) ?? null
    if (!(await setSessionLabel(db, user.id, id, label))) {
      throw new NotFoundError('The session was not found.')
    }
    return sendOk(reply, { ok: true })
  })

  app.delete('/auth/sessions/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    if (!(await revokeSession(db, user.id, id))) {
      throw new NotFoundError('The session was not found.')
    }
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'session_revoked',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
      metadata: { sessionId: id },
    })
    return sendOk(reply, { ok: true })
  })
}

// Reads a WebAuthn response object from the request body without trusting its
// shape; the library performs the actual structural validation.
function readWebAuthnResponse<T>(body: Record<string, unknown>, key: string): T {
  const value = body[key]
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError(`"${key}" must be an object.`)
  }
  return value as T
}
