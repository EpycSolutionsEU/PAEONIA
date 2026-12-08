// Account profile, cloud-preference and registration-completion routes.
//
// These routes extend the existing authentication surface. They never create an
// account (that stays in `/auth/register`) and never advertise a cloud
// capability that does not exist — the availability signal comes from
// `CLOUD_SYNC_AVAILABLE` in `auth/profile.ts`.
import type { FastifyInstance } from 'fastify'
import type { AppContext, PublicUser } from '../types.js'
import { ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readBoolean } from '../common/validate.js'
import { requireUser } from './guard.js'
import { clientUserAgent } from './sign-in.js'
import { recordAuthEvent } from './service.js'
import {
  CLOUD_SYNC_AVAILABLE,
  getCloudPreferences,
  getConsent,
  getProfile,
  isRegistrationComplete,
  markRegistrationComplete,
  normaliseCountry,
  normaliseCurrency,
  normaliseTimezone,
  recordConsent,
  updateCloudPreferences,
  updateProfile,
} from './profile.js'

export function registerProfileRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  // The complete account view used by the registration review step and the
  // account settings page.
  async function overview(user: PublicUser) {
    const [profile, consent, cloudPreferences, registrationCompleted] = await Promise.all([
      getProfile(db, user.id),
      getConsent(db, user.id),
      getCloudPreferences(db, user.id),
      isRegistrationComplete(db, user.id),
    ])
    return {
      user,
      profile,
      consent,
      cloudPreferences,
      registrationCompleted,
      cloudSyncAvailable: CLOUD_SYNC_AVAILABLE,
    }
  }

  app.get('/auth/profile', async (request, reply) => {
    const user = await requireUser(request, context)
    return sendOk(reply, await overview(user))
  })

  app.patch('/auth/profile', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const result = await updateProfile(db, user.id, {
      displayName: readNullableText(body, 'displayName', 120),
      firstName: readNullableText(body, 'firstName', 120),
      lastName: readNullableText(body, 'lastName', 120),
      locale: readNullableText(body, 'locale', 35),
      country: normaliseCountry(readNullableText(body, 'country', 2)),
      currency: normaliseCurrency(readNullableText(body, 'currency', 3)),
      timezone: normaliseTimezone(readNullableText(body, 'timezone', 64)),
    })
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'profile_updated',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
    })
    return sendOk(reply, result)
  })

  app.put('/auth/preferences/cloud', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const syncOptIn = readBoolean(body, 'syncOptIn')
    const requestedMultiDevice = readBoolean(body, 'multiDeviceSync')
    const cloudPreferences = await updateCloudPreferences(db, user.id, {
      syncOptIn,
      // Cross-device synchronisation is only meaningful when synchronisation
      // itself is switched on.
      multiDeviceSync: syncOptIn && requestedMultiDevice,
    })
    return sendOk(reply, { cloudPreferences, cloudSyncAvailable: CLOUD_SYNC_AVAILABLE })
  })

  // Finishes the guided registration: records the required consents, keeps the
  // optional consent separate and marks the flow as completed.
  app.post('/auth/registration/complete', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const acceptTerms = readBoolean(body, 'acceptTerms')
    const acceptPrivacy = readBoolean(body, 'acceptPrivacy')
    const productUpdatesOptIn = readBoolean(body, 'productUpdatesOptIn', { optional: true }) ?? false
    if (!acceptTerms || !acceptPrivacy) {
      throw new ValidationError('The terms of use and the privacy notice must be accepted.')
    }
    await recordConsent(db, user.id, {
      termsAccepted: true,
      privacyAccepted: true,
      productUpdatesOptIn,
    })
    await markRegistrationComplete(db, user.id)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'registration_completed',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
      metadata: { productUpdatesOptIn },
    })
    return sendOk(reply, await overview(user))
  })
}

// Reads an optional, nullable text value. `undefined` means "leave unchanged";
// an explicit `null` or an empty string clears the value.
function readNullableText(
  record: Record<string, unknown>,
  key: string,
  max: number,
): string | null | undefined {
  const raw = record[key]
  if (raw === undefined) {
    return undefined
  }
  if (raw === null) {
    return null
  }
  if (typeof raw !== 'string') {
    throw new ValidationError(`"${key}" must be a string or null.`)
  }
  const value = raw.trim()
  if (value.length === 0) {
    return null
  }
  if (value.length > max) {
    throw new ValidationError(`"${key}" must be at most ${max} characters long.`)
  }
  return value
}
