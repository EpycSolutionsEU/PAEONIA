// Administration routes.
//
// Everything here is protected by the in-house RBAC system: a request must
// carry a valid session and the user must hold the permission the route
// requires. Access decisions go exclusively through `hasPermission`, so the
// permission catalog in `auth/permissions.ts` is the single source of truth.
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { AppContext, PublicUser } from '../types.js'
import { ForbiddenError, NotFoundError, ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readBoolean, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import {
  ADMIN_ROLE_KEY,
  createRole,
  deleteRole,
  getUserAccess,
  grantRoleByKey,
  hasPermission,
  listPermissions,
  listRoles,
  listUsersWithRoles,
  revokeRole,
  updateRole,
  type UpdateRoleInput,
} from '../auth/permissions.js'
import { findPublicUserById } from '../auth/service.js'
import { PROVIDER_KINDS, getPreset, type ProviderKind } from '../auth/oauth/presets.js'
import {
  createProvider,
  deleteProvider,
  listProviders,
  updateProvider,
  type UpdateProviderInput,
} from '../auth/oauth/providers.js'

const MAX_USER_PAGE = 200
const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/
const ROLE_KEY_PATTERN = /^[a-z0-9]([a-z0-9._-]{0,62})?$/

export function registerAdminRoutes(app: FastifyInstance, context: AppContext): void {
  const { db, config } = context

  // Resolves the signed-in user and enforces a permission; throws otherwise.
  async function authorize(request: FastifyRequest, permission: string): Promise<PublicUser> {
    const user = await requireUser(request, context)
    if (!(await hasPermission(db, user.id, permission))) {
      throw new ForbiddenError('You do not have permission to perform this action.')
    }
    return user
  }

  // --- Current administrator --------------------------------------------------

  app.get('/admin/me', async (request, reply) => {
    const user = await authorize(request, 'admin.access')
    const access = await getUserAccess(db, user.id)
    return sendOk(reply, { user, access })
  })

  // --- Authentication providers ----------------------------------------------

  app.get('/admin/providers', async (request, reply) => {
    await authorize(request, 'providers.read')
    const providers = await listProviders(db)
    return sendOk(reply, { providers })
  })

  // Kind templates that pre-fill endpoints and scopes in the admin UI.
  app.get('/admin/providers/presets', async (request, reply) => {
    await authorize(request, 'providers.read')
    const presets = PROVIDER_KINDS.map((kind) => getPreset(kind))
    return sendOk(reply, { kinds: PROVIDER_KINDS, presets })
  })

  app.post('/admin/providers', async (request, reply) => {
    await authorize(request, 'providers.write')
    const body = asRecord(request.body)

    const slug = readString(body, 'slug', { min: 1, max: 64 })
    if (!SLUG_PATTERN.test(slug)) {
      throw new ValidationError(
        '"slug" must contain only lowercase letters, digits and hyphens.',
      )
    }
    const kind = readString(body, 'kind', { max: 32 })
    if (!isProviderKind(kind)) {
      throw new ValidationError('"kind" is not a supported provider type.')
    }
    const preset = getPreset(kind)
    const displayName = readString(body, 'displayName', { min: 1, max: 120 })
    const enabled = readBoolean(body, 'enabled', { optional: true }) ?? false
    const clientId = readString(body, 'clientId', { min: 1, max: 500 })
    const clientSecret = readString(body, 'clientSecret', { optional: true, max: 4000 }) ?? ''
    const scopes = readWithFallback(body, 'scopes', preset.scopes)
    const authorizationEndpoint = readWithFallback(
      body,
      'authorizationEndpoint',
      preset.authorizationEndpoint,
    )
    const tokenEndpoint = readWithFallback(body, 'tokenEndpoint', preset.tokenEndpoint)
    if (authorizationEndpoint.length === 0 || tokenEndpoint.length === 0) {
      throw new ValidationError('The authorization and token endpoints are required.')
    }

    const provider = await createProvider(
      db,
      {
        slug,
        displayName,
        kind,
        enabled,
        clientId,
        clientSecret,
        scopes,
        authorizationEndpoint,
        tokenEndpoint,
        userinfoEndpoint: readOptional(body, 'userinfoEndpoint', 500),
        issuer: readOptional(body, 'issuer', 500),
      },
      config.authSecret,
    )
    return sendOk(reply, { provider }, 201)
  })

  app.patch('/admin/providers/:id', async (request, reply) => {
    await authorize(request, 'providers.write')
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)

    const input: UpdateProviderInput = {}
    const displayName = readString(body, 'displayName', { optional: true, max: 120 })
    if (displayName !== undefined && displayName.length > 0) input.displayName = displayName
    const enabled = readBoolean(body, 'enabled', { optional: true })
    if (enabled !== undefined) input.enabled = enabled
    const clientId = readString(body, 'clientId', { optional: true, max: 500 })
    if (clientId !== undefined && clientId.length > 0) input.clientId = clientId
    // An empty secret is treated as "leave unchanged"; secrets are never shown.
    const clientSecret = readString(body, 'clientSecret', { optional: true, max: 4000 })
    if (clientSecret !== undefined && clientSecret.length > 0) input.clientSecret = clientSecret
    const scopes = readString(body, 'scopes', { optional: true, max: 500 })
    if (scopes !== undefined && scopes.length > 0) input.scopes = scopes
    const authorizationEndpoint = readString(body, 'authorizationEndpoint', {
      optional: true,
      max: 500,
    })
    if (authorizationEndpoint !== undefined && authorizationEndpoint.length > 0) {
      input.authorizationEndpoint = authorizationEndpoint
    }
    const tokenEndpoint = readString(body, 'tokenEndpoint', { optional: true, max: 500 })
    if (tokenEndpoint !== undefined && tokenEndpoint.length > 0) input.tokenEndpoint = tokenEndpoint
    if ('userinfoEndpoint' in body) input.userinfoEndpoint = readOptional(body, 'userinfoEndpoint', 500)
    if ('issuer' in body) input.issuer = readOptional(body, 'issuer', 500)

    const provider = await updateProvider(db, id, input, config.authSecret)
    return sendOk(reply, { provider })
  })

  app.delete('/admin/providers/:id', async (request, reply) => {
    await authorize(request, 'providers.write')
    const { id } = request.params as { id: string }
    await deleteProvider(db, id)
    return sendOk(reply, { ok: true })
  })

  // --- Roles and permissions --------------------------------------------------

  app.get('/admin/permissions', async (request, reply) => {
    await authorize(request, 'roles.read')
    const permissions = await listPermissions(db)
    return sendOk(reply, { permissions })
  })

  app.get('/admin/roles', async (request, reply) => {
    await authorize(request, 'roles.read')
    const roles = await listRoles(db)
    return sendOk(reply, { roles })
  })

  app.post('/admin/roles', async (request, reply) => {
    await authorize(request, 'roles.write')
    const body = asRecord(request.body)
    const key = readString(body, 'key', { min: 1, max: 64 })
    if (!ROLE_KEY_PATTERN.test(key)) {
      throw new ValidationError('"key" must contain only lowercase letters, digits, dots, dashes and underscores.')
    }
    if (key === ADMIN_ROLE_KEY) {
      throw new ValidationError('This role key is reserved.')
    }
    const name = readString(body, 'name', { min: 1, max: 120 })
    const description = readString(body, 'description', { optional: true, max: 500 }) ?? null
    const permissions = readStringArray(body, 'permissions') ?? []
    const role = await createRole(db, { key, name, description, permissions })
    return sendOk(reply, { role }, 201)
  })

  app.patch('/admin/roles/:id', async (request, reply) => {
    await authorize(request, 'roles.write')
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)

    const input: UpdateRoleInput = {}
    const name = readString(body, 'name', { optional: true, max: 120 })
    if (name !== undefined && name.length > 0) input.name = name
    if ('description' in body) {
      input.description = readString(body, 'description', { optional: true, max: 500 }) ?? null
    }
    const permissions = readStringArray(body, 'permissions')
    if (permissions !== undefined) input.permissions = permissions

    const role = await updateRole(db, id, input)
    return sendOk(reply, { role })
  })

  app.delete('/admin/roles/:id', async (request, reply) => {
    await authorize(request, 'roles.write')
    const { id } = request.params as { id: string }
    await deleteRole(db, id)
    return sendOk(reply, { ok: true })
  })

  // --- Users and role assignments --------------------------------------------

  app.get('/admin/users', async (request, reply) => {
    await authorize(request, 'users.read')
    const query = (request.query ?? {}) as Record<string, unknown>
    const search = typeof query.search === 'string' ? query.search : undefined
    const users = await listUsersWithRoles(db, { search, limit: MAX_USER_PAGE })
    return sendOk(reply, { users })
  })

  app.post('/admin/users/:id/roles', async (request, reply) => {
    const admin = await authorize(request, 'users.write')
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)
    const roleKey = readString(body, 'roleKey', { min: 1, max: 64 })
    if (!(await findPublicUserById(db, id))) {
      throw new NotFoundError('The user was not found.')
    }
    await grantRoleByKey(db, { userId: id, roleKey, grantedBy: admin.id })
    return sendOk(reply, { ok: true })
  })

  app.delete('/admin/users/:id/roles/:roleId', async (request, reply) => {
    await authorize(request, 'users.write')
    const { id, roleId } = request.params as { id: string; roleId: string }
    const removed = await revokeRole(db, id, roleId)
    if (!removed) {
      throw new NotFoundError('The role assignment was not found.')
    }
    return sendOk(reply, { ok: true })
  })
}

function isProviderKind(value: string): value is ProviderKind {
  return (PROVIDER_KINDS as readonly string[]).includes(value)
}

// Reads a required string that falls back to a preset default when omitted.
function readWithFallback(
  body: Record<string, unknown>,
  key: string,
  fallback: string,
): string {
  const value = readString(body, key, { optional: true, max: 500 })
  return value !== undefined && value.length > 0 ? value : fallback
}

// Reads an optional free-text value, normalizing an empty string to null.
function readOptional(body: Record<string, unknown>, key: string, max: number): string | null {
  const value = readString(body, key, { optional: true, max })
  return value !== undefined && value.length > 0 ? value : null
}

// Reads an optional array of strings.
function readStringArray(body: Record<string, unknown>, key: string): string[] | undefined {
  const raw = body[key]
  if (raw === undefined || raw === null) {
    return undefined
  }
  if (!Array.isArray(raw)) {
    throw new ValidationError(`"${key}" must be an array of strings.`)
  }
  return raw.map((entry) => {
    if (typeof entry !== 'string') {
      throw new ValidationError(`"${key}" must be an array of strings.`)
    }
    return entry
  })
}
