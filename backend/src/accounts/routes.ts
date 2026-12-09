// Account routes.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { NotFoundError, ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readAmount, readBoolean, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import {
  createAccount,
  deleteAccount,
  getAccount,
  isAccountType,
  listAccounts,
  updateAccount,
  type UpdateAccountInput,
} from './service.js'

export function registerAccountRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  app.get('/accounts', async (request, reply) => {
    const user = await requireUser(request, context)
    const accounts = await listAccounts(db, user.id)
    return sendOk(reply, { accounts })
  })

  app.post('/accounts', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const name = readString(body, 'name', { min: 1, max: 120 })
    const type = readString(body, 'type', { optional: true, max: 32 }) ?? 'checking'
    if (!isAccountType(type)) {
      throw new ValidationError('"type" is not a supported account type.')
    }
    const currency = (readString(body, 'currency', { optional: true, max: 3 }) ?? 'EUR').toUpperCase()
    const openingBalance = readAmountOrDefault(body, 'openingBalance', '0.00')
    const institutionName = readString(body, 'institutionName', { optional: true, max: 120 }) ?? null
    const iban = readString(body, 'iban', { optional: true, max: 34 }) ?? null
    const description = readString(body, 'description', { optional: true, max: 500 }) ?? null

    const account = await createAccount(db, user.id, {
      name,
      type,
      currency,
      openingBalance,
      institutionName,
      iban,
      description,
    })
    return sendOk(reply, { account }, 201)
  })

  app.get('/accounts/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const account = await getAccount(db, user.id, id)
    if (!account) {
      throw new NotFoundError('The account was not found.')
    }
    return sendOk(reply, { account })
  })

  app.patch('/accounts/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)

    const input: UpdateAccountInput = {}
    const name = readString(body, 'name', { optional: true, max: 120 })
    if (name !== undefined) input.name = name
    const type = readString(body, 'type', { optional: true, max: 32 })
    if (type !== undefined) {
      if (!isAccountType(type)) {
        throw new ValidationError('"type" is not a supported account type.')
      }
      input.type = type
    }
    const currency = readString(body, 'currency', { optional: true, max: 3 })
    if (currency !== undefined) input.currency = currency.toUpperCase()
    if (body.openingBalance !== undefined) input.openingBalance = readAmount(body, 'openingBalance')
    if (body.institutionName !== undefined) {
      input.institutionName = readString(body, 'institutionName', { optional: true, max: 120 }) ?? null
    }
    if (body.iban !== undefined) {
      input.iban = readString(body, 'iban', { optional: true, max: 34 }) ?? null
    }
    if (body.description !== undefined) {
      input.description = readString(body, 'description', { optional: true, max: 500 }) ?? null
    }
    const archived = readBoolean(body, 'archived', { optional: true })
    if (archived !== undefined) input.archived = archived

    const account = await updateAccount(db, user.id, id, input)
    return sendOk(reply, { account })
  })

  app.delete('/accounts/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    await deleteAccount(db, user.id, id)
    return sendOk(reply, { ok: true })
  })
}

// Reads an optional amount, falling back to `fallback` when it is absent.
function readAmountOrDefault(
  body: Record<string, unknown>,
  key: string,
  fallback: string,
): string {
  return body[key] === undefined || body[key] === null ? fallback : readAmount(body, key)
}
