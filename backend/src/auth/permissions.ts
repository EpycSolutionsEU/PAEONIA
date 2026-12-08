// Role-based access control.
//
// Roles bundle permissions; a permission is a stable dotted key such as
// `providers.write`. The `admin` and `user` roles are system roles created by
// the migration. Access decisions MUST go through `hasPermission` so that a
// single change here covers every protected route.
import type { Db, DbClient } from '../common/db.js'
import { withTransaction } from '../common/db.js'
import { ConflictError, NotFoundError, ValidationError } from '../common/errors.js'

// The complete set of permissions the application understands. Kept in code so
// that the administration UI can present the catalog even before any role
// references a permission.
export const PERMISSION_CATALOG: readonly string[] = [
  'admin.access',
  'users.read',
  'users.write',
  'roles.read',
  'roles.write',
  'providers.read',
  'providers.write',
]

export const ADMIN_ROLE_KEY = 'admin'
export const DEFAULT_ROLE_KEY = 'user'

export interface Permission {
  key: string
  description: string | null
}

export interface Role {
  id: string
  key: string
  name: string
  description: string | null
  isSystem: boolean
  permissions: string[]
}

export interface UserAccess {
  roles: string[]
  permissions: string[]
}

interface RoleRow {
  id: string
  key: string
  name: string
  description: string | null
  is_system: boolean
}

export async function listPermissions(pool: Db): Promise<Permission[]> {
  const result = await pool.query<{ key: string; description: string | null }>(
    'SELECT key, description FROM permissions ORDER BY key',
  )
  return result.rows.map((row) => ({ key: row.key, description: row.description }))
}

export async function listRoles(pool: Db): Promise<Role[]> {
  const result = await pool.query<RoleRow>(
    'SELECT id, key, name, description, is_system FROM roles ORDER BY is_system DESC, key',
  )
  const grants = await pool.query<{ role_id: string; key: string }>(
    `SELECT rp.role_id, p.key
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id`,
  )
  const byRole = new Map<string, string[]>()
  for (const grant of grants.rows) {
    const list = byRole.get(grant.role_id) ?? []
    list.push(grant.key)
    byRole.set(grant.role_id, list)
  }
  return result.rows.map((row) => ({
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    isSystem: row.is_system,
    permissions: (byRole.get(row.id) ?? []).sort(),
  }))
}

// Resolves the effective role keys and permissions of a user.
export async function getUserAccess(pool: Db, userId: string): Promise<UserAccess> {
  const roles = await pool.query<{ key: string }>(
    `SELECT r.key FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1`,
    [userId],
  )
  const permissions = await pool.query<{ key: string }>(
    `SELECT DISTINCT p.key
       FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       JOIN permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = $1`,
    [userId],
  )
  return {
    roles: roles.rows.map((row) => row.key).sort(),
    permissions: permissions.rows.map((row) => row.key).sort(),
  }
}

export async function hasPermission(
  pool: Db,
  userId: string,
  permission: string,
): Promise<boolean> {
  const result = await pool.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM user_roles ur
         JOIN role_permissions rp ON rp.role_id = ur.role_id
         JOIN permissions p ON p.id = rp.permission_id
        WHERE ur.user_id = $1 AND p.key = $2
     ) AS allowed`,
    [userId, permission],
  )
  return result.rows[0]?.allowed ?? false
}

export interface AdminUser {
  id: string
  email: string
  displayName: string | null
  emailVerified: boolean
  createdAt: string
  roles: Array<{ id: string; key: string; name: string }>
}

// Lists user accounts together with their role assignments. `search` matches
// the email address or display name; the result is bounded by `limit`.
export async function listUsersWithRoles(
  pool: Db,
  options: { search?: string; limit: number },
): Promise<AdminUser[]> {
  const search = options.search?.trim() ?? ''
  const result = await pool.query<{
    id: string
    email: string
    display_name: string | null
    email_verified: boolean
    created_at: Date
  }>(
    `SELECT id, email, display_name, email_verified, created_at
       FROM users
      WHERE $1 = ''
         OR email ILIKE '%' || $1 || '%'
         OR coalesce(display_name, '') ILIKE '%' || $1 || '%'
      ORDER BY created_at DESC
      LIMIT $2`,
    [search, options.limit],
  )
  const ids = result.rows.map((row) => row.id)
  const byUser = new Map<string, Array<{ id: string; key: string; name: string }>>()
  if (ids.length > 0) {
    const grants = await pool.query<{ user_id: string; id: string; key: string; name: string }>(
      `SELECT ur.user_id, r.id, r.key, r.name
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = ANY($1::uuid[])`,
      [ids],
    )
    for (const grant of grants.rows) {
      const list = byUser.get(grant.user_id) ?? []
      list.push({ id: grant.id, key: grant.key, name: grant.name })
      byUser.set(grant.user_id, list)
    }
  }
  return result.rows.map((row) => ({
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: row.email_verified,
    createdAt: row.created_at.toISOString(),
    roles: byUser.get(row.id) ?? [],
  }))
}

// Grants a role (by key) to a user. Idempotent when the grant already exists.
export async function grantRoleByKey(
  pool: Db,
  options: { userId: string; roleKey: string; grantedBy?: string | null },
): Promise<void> {
  const result = await pool.query(
    `INSERT INTO user_roles (user_id, role_id, granted_by)
     SELECT $1, r.id, $3 FROM roles r WHERE r.key = $2
     ON CONFLICT (user_id, role_id) DO NOTHING`,
    [options.userId, options.roleKey, options.grantedBy ?? null],
  )
  if ((result.rowCount ?? 0) === 0) {
    const exists = await pool.query('SELECT 1 FROM roles WHERE key = $1', [options.roleKey])
    if (exists.rows.length === 0) {
      throw new NotFoundError('The role was not found.')
    }
  }
}

// Revokes a role from a user. The last remaining administrator cannot be
// revoked, which prevents an unrecoverable lockout of the administration area.
export async function revokeRole(pool: Db, userId: string, roleId: string): Promise<boolean> {
  const role = await pool.query<{ key: string }>('SELECT key FROM roles WHERE id = $1', [roleId])
  const key = role.rows[0]?.key
  if (key === undefined) {
    throw new NotFoundError('The role was not found.')
  }
  if (key === ADMIN_ROLE_KEY) {
    const admins = await pool.query<{ user_id: string }>(
      `SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.key = $1`,
      [ADMIN_ROLE_KEY],
    )
    const others = admins.rows.filter((row) => row.user_id !== userId)
    const isAdmin = admins.rows.some((row) => row.user_id === userId)
    if (isAdmin && others.length === 0) {
      throw new ValidationError('At least one administrator must remain.')
    }
  }
  const result = await pool.query('DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2', [
    userId,
    roleId,
  ])
  return (result.rowCount ?? 0) > 0
}

export interface CreateRoleInput {
  key: string
  name: string
  description: string | null
  permissions: string[]
}

export async function createRole(pool: Db, input: CreateRoleInput): Promise<Role> {
  try {
    const id = await withTransaction(pool, async (client) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO roles (key, name, description, is_system)
         VALUES ($1, $2, $3, FALSE) RETURNING id`,
        [input.key, input.name, input.description],
      )
      const created = inserted.rows[0]?.id
      if (!created) {
        throw new Error('Role insert returned no row.')
      }
      await replaceRolePermissions(client, created, input.permissions)
      return created
    })
    return await requireRoleById(pool, id)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('A role with this key already exists.')
    }
    throw error
  }
}

export interface UpdateRoleInput {
  name?: string
  description?: string | null
  permissions?: string[]
}

export async function updateRole(pool: Db, roleId: string, input: UpdateRoleInput): Promise<Role> {
  await withTransaction(pool, async (client) => {
    const current = await client.query<RoleRow>(
      'SELECT id, key, name, description, is_system FROM roles WHERE id = $1 FOR UPDATE',
      [roleId],
    )
    const role = current.rows[0]
    if (!role) {
      throw new NotFoundError('The role was not found.')
    }
    await client.query(
      'UPDATE roles SET name = $1, description = $2, updated_at = now() WHERE id = $3',
      [
        input.name ?? role.name,
        input.description === undefined ? role.description : input.description,
        roleId,
      ],
    )
    if (input.permissions !== undefined) {
      await replaceRolePermissions(client, roleId, input.permissions)
    }
  })
  return requireRoleById(pool, roleId)
}

export async function deleteRole(pool: Db, roleId: string): Promise<void> {
  const role = await pool.query<{ is_system: boolean }>(
    'SELECT is_system FROM roles WHERE id = $1',
    [roleId],
  )
  if (role.rows.length === 0) {
    throw new NotFoundError('The role was not found.')
  }
  if (role.rows[0]?.is_system) {
    throw new ValidationError('System roles cannot be deleted.')
  }
  await pool.query('DELETE FROM roles WHERE id = $1', [roleId])
}

// Grants the default role to a new account and, when the account is the first
// one or its email is on the bootstrap list, the administrator role.
export async function ensureFounderAccess(
  pool: Db,
  options: { userId: string; email: string; bootstrapAdminEmails: readonly string[] },
): Promise<void> {
  await grantRoleByKey(pool, { userId: options.userId, roleKey: DEFAULT_ROLE_KEY })
  if (options.bootstrapAdminEmails.includes(options.email.toLowerCase())) {
    await grantRoleByKey(pool, { userId: options.userId, roleKey: ADMIN_ROLE_KEY })
    return
  }
  // The very first account to exist becomes an administrator so that the
  // administration area is always reachable.
  const adminCount = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM user_roles ur JOIN roles r ON r.id = ur.role_id
      WHERE r.key = $1`,
    [ADMIN_ROLE_KEY],
  )
  if ((adminCount.rows[0]?.count ?? '0') === '0') {
    await grantRoleByKey(pool, { userId: options.userId, roleKey: ADMIN_ROLE_KEY })
  }
}

async function requireRoleById(pool: Db, roleId: string): Promise<Role> {
  const roles = await listRoles(pool)
  const role = roles.find((entry) => entry.id === roleId)
  if (!role) {
    throw new NotFoundError('The role was not found.')
  }
  return role
}

async function replaceRolePermissions(
  client: DbClient,
  roleId: string,
  permissions: readonly string[],
): Promise<void> {
  const unique = [...new Set(permissions)]
  const known = await client.query<{ key: string }>(
    'SELECT key FROM permissions WHERE key = ANY($1::text[])',
    [unique],
  )
  if (known.rows.length !== unique.length) {
    throw new ValidationError('One or more permissions are unknown.')
  }
  await client.query('DELETE FROM role_permissions WHERE role_id = $1', [roleId])
  if (unique.length === 0) {
    return
  }
  await client.query(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT $1, p.id FROM permissions p WHERE p.key = ANY($2::text[])`,
    [roleId, unique],
  )
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  )
}
