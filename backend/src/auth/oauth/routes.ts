// Federated sign-in and account-linking routes.
//
// Two entry points start an authorization request: `.../start` for a sign-in
// and `.../link/start` for linking a provider to the account that is already
// signed in. Both return the provider authorization URL, which the client
// opens. The provider then calls back to `.../callback`, which is also reached
// through a form POST for providers that use the `form_post` response mode.
//
// The callback always answers with a redirect to the frontend; it never returns
// the JSON envelope, because it is reached by the browser rather than by the
// SPA. Only our own frontend origin is ever used as the redirect target.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { AppContext } from '../../types.js'
import type { Config } from '../../config.js'
import { NotFoundError, TooManyRequestsError } from '../../common/errors.js'
import { sendOk } from '../../common/http.js'
import { requireUser } from '../guard.js'
import { clientUserAgent, establishSession } from '../sign-in.js'
import { recordAuthEvent } from '../service.js'
import { listIdentities, linkProfileToUser, resolveOAuthUser, unlinkIdentity } from './identities.js'
import {
  buildAuthorizationUrl,
  codeChallenge,
  createAuthorizationRequest,
  exchangeCode,
  fetchProfile,
} from './flow.js'
import { getProviderById, getProviderBySlug, listLoginProviders, type ProviderRow } from './providers.js'
import {
  consumeAuthorizationRequest,
  createAuthorizationRequestRecord,
  purgeExpiredAuthorizationRequests,
} from './requests.js'

// Frontend paths the callback returns to.
const LOGIN_CALLBACK_PATH = '/oauth/callback'
const SECURITY_PATH = '/security'

export function registerOAuthRoutes(app: FastifyInstance, context: AppContext): void {
  const { db, config, rateLimiter } = context

  function limit(name: string, request: FastifyRequest): void {
    const result = rateLimiter.consume(`${name}:${request.ip}`)
    if (!result.allowed) {
      throw new TooManyRequestsError(undefined, result.retryAfterSeconds)
    }
  }

  // Creates the stored authorization request and returns the provider URL.
  async function beginAuthorization(
    provider: ProviderRow,
    linkUserId: string | null,
  ): Promise<string> {
    await purgeExpiredAuthorizationRequests(db)
    const authorization = createAuthorizationRequest()
    const redirectUri = `${config.apiBaseUrl}/auth/oauth/${provider.slug}/callback`
    await createAuthorizationRequestRecord(db, {
      state: authorization.state,
      providerId: provider.id,
      codeVerifier: authorization.codeVerifier,
      nonce: authorization.nonce,
      redirectUri,
      linkUserId,
      ttlMs: config.tokenTtl.oauthStateMinutes * 60 * 1000,
    })
    return buildAuthorizationUrl(provider, {
      redirectUri,
      state: authorization.state,
      codeChallenge: codeChallenge(authorization.codeVerifier),
      nonce: authorization.nonce,
    })
  }

  async function requireEnabledProvider(slug: string): Promise<ProviderRow> {
    const provider = await getProviderBySlug(db, slug)
    if (!provider || !provider.enabled) {
      throw new NotFoundError('This sign-in provider is not available.')
    }
    return provider
  }

  function failureRedirect(link: boolean, reason: string): string {
    return link
      ? frontendUrl(config, SECURITY_PATH, { linkError: reason })
      : frontendUrl(config, LOGIN_CALLBACK_PATH, { status: 'error', reason })
  }

  function successRedirect(link: boolean, slug: string): string {
    return link
      ? frontendUrl(config, SECURITY_PATH, { linked: slug })
      : frontendUrl(config, LOGIN_CALLBACK_PATH, { status: 'success' })
  }

  // Shared handling for the GET and POST callback variants.
  async function handleCallback(
    request: FastifyRequest,
    reply: FastifyReply,
    params: Record<string, unknown>,
  ): Promise<FastifyReply> {
    const state = readParam(params, 'state')
    if (state === null) {
      return redirect(reply, failureRedirect(false, 'invalid_request'))
    }
    const authorization = await consumeAuthorizationRequest(db, state)
    if (!authorization) {
      return redirect(reply, failureRedirect(false, 'invalid_state'))
    }
    const linkUserId = authorization.linkUserId
    const linking = linkUserId !== null

    const providerError = readParam(params, 'error')
    const code = readParam(params, 'code')
    if (providerError !== null || code === null) {
      return redirect(reply, failureRedirect(linking, 'provider_error'))
    }

    const provider = await getProviderById(db, authorization.providerId)
    if (!provider || !provider.enabled) {
      return redirect(reply, failureRedirect(linking, 'provider_unavailable'))
    }

    let profile
    try {
      const tokens = await exchangeCode(provider, config.authSecret, {
        code,
        redirectUri: authorization.redirectUri,
        codeVerifier: authorization.codeVerifier,
      })
      profile = await fetchProfile(provider, tokens, authorization.nonce)
    } catch {
      return redirect(reply, failureRedirect(linking, 'provider_rejected'))
    }

    if (linkUserId !== null) {
      try {
        await linkProfileToUser(db, { userId: linkUserId, provider, profile })
      } catch {
        return redirect(reply, failureRedirect(true, 'link_failed'))
      }
      await recordAuthEvent(db, {
        userId: linkUserId,
        type: 'identity_linked',
        ipAddress: request.ip,
        userAgent: clientUserAgent(request),
        metadata: { provider: provider.slug },
      })
      return redirect(reply, successRedirect(true, provider.slug))
    }

    let resolved
    try {
      resolved = await resolveOAuthUser(db, {
        provider,
        profile,
        bootstrapAdminEmails: config.bootstrapAdminEmails,
      })
    } catch {
      return redirect(reply, failureRedirect(false, 'account_unavailable'))
    }
    await establishSession(context, request, reply, resolved.user)
    await recordAuthEvent(db, {
      userId: resolved.user.id,
      type: resolved.created ? 'login_federated_registered' : 'login_federated',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
      metadata: { provider: provider.slug },
    })
    return redirect(reply, successRedirect(false, provider.slug))
  }

  // --- Public ----------------------------------------------------------------

  // Providers available for sign-in. Only the display data is exposed.
  app.get('/auth/oauth/providers', async (_request, reply) => {
    const providers = await listLoginProviders(db)
    return sendOk(reply, { providers })
  })

  // Starts a federated sign-in and returns the provider authorization URL.
  app.post('/auth/oauth/:slug/start', async (request, reply) => {
    limit('oauth_start', request)
    const { slug } = request.params as { slug: string }
    const provider = await requireEnabledProvider(slug)
    const authorizationUrl = await beginAuthorization(provider, null)
    return sendOk(reply, { authorizationUrl })
  })

  app.get('/auth/oauth/:slug/callback', async (request, reply) => {
    return handleCallback(request, reply, (request.query ?? {}) as Record<string, unknown>)
  })

  // Providers using `response_mode=form_post` (Apple) deliver the result as an
  // urlencoded form POST rather than query parameters.
  app.post('/auth/oauth/:slug/callback', async (request, reply) => {
    return handleCallback(request, reply, (request.body ?? {}) as Record<string, unknown>)
  })

  // --- Account linking (authenticated) ---------------------------------------

  app.post('/auth/oauth/:slug/link/start', async (request, reply) => {
    limit('oauth_link_start', request)
    const user = await requireUser(request, context)
    const { slug } = request.params as { slug: string }
    const provider = await requireEnabledProvider(slug)
    const authorizationUrl = await beginAuthorization(provider, user.id)
    return sendOk(reply, { authorizationUrl })
  })

  app.get('/auth/identities', async (request, reply) => {
    const user = await requireUser(request, context)
    const identities = await listIdentities(db, user.id)
    return sendOk(reply, { identities })
  })

  app.delete('/auth/identities/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    await unlinkIdentity(db, user.id, id)
    await recordAuthEvent(db, {
      userId: user.id,
      type: 'identity_unlinked',
      ipAddress: request.ip,
      userAgent: clientUserAgent(request),
      metadata: { identityId: id },
    })
    return sendOk(reply, { ok: true })
  })
}

// Builds an absolute URL on the frontend origin. Only the configured frontend
// base is used, so the callback can never be turned into an open redirect.
function frontendUrl(config: Config, path: string, params: Record<string, string>): string {
  const url = new URL(path, config.appBaseUrl)
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }
  return url.toString()
}

function redirect(reply: FastifyReply, location: string): FastifyReply {
  reply.header('Cache-Control', 'no-store')
  // 303 converts the (possibly POST) callback request into a GET navigation.
  return reply.redirect(location, 303)
}

function readParam(source: Record<string, unknown>, key: string): string | null {
  const value = source[key]
  if (typeof value === 'string' && value.length > 0) {
    return value
  }
  return null
}
