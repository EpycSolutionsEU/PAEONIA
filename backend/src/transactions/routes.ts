// Transaction routes.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { NotFoundError, ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readAmount, readDate, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  isTransactionSort,
  listTransactions,
  updateTransaction,
  type TransactionSort,
  type UpdateTransactionInput,
} from './service.js'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200
const MAX_SEARCH_LENGTH = 100

export function registerTransactionRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  app.get('/transactions', async (request, reply) => {
    const user = await requireUser(request, context)
    const query = request.query as Record<string, string | undefined>
    const result = await listTransactions(db, user.id, {
      accountId: query.accountId,
      from: query.from,
      to: query.to,
      search: readSearch(query.search),
      sort: readSort(query.sort),
      limit: readLimit(query.limit),
      offset: readOffset(query.offset),
    })
    return sendOk(reply, result)
  })

  app.post('/transactions', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const accountId = readString(body, 'accountId', { min: 1, max: 64 })
    const bookedAt = readDate(body, 'bookedAt')
    const amount = readAmount(body, 'amount')
    const description = readString(body, 'description', { optional: true, max: 500 }) ?? null
    const counterparty = readString(body, 'counterparty', { optional: true, max: 200 }) ?? null
    const category = readString(body, 'category', { optional: true, max: 100 }) ?? null

    const transaction = await createTransaction(db, user.id, {
      accountId,
      bookedAt,
      amount,
      description,
      counterparty,
      category,
    })
    return sendOk(reply, { transaction }, 201)
  })

  app.get('/transactions/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const transaction = await getTransaction(db, user.id, id)
    if (!transaction) {
      throw new NotFoundError('The transaction was not found.')
    }
    return sendOk(reply, { transaction })
  })

  app.patch('/transactions/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)

    const input: UpdateTransactionInput = {}
    if (body.bookedAt !== undefined) input.bookedAt = readDate(body, 'bookedAt')
    if (body.amount !== undefined) input.amount = readAmount(body, 'amount')
    if (body.description !== undefined) {
      input.description = readString(body, 'description', { optional: true, max: 500 }) ?? null
    }
    if (body.counterparty !== undefined) {
      input.counterparty = readString(body, 'counterparty', { optional: true, max: 200 }) ?? null
    }
    if (body.category !== undefined) {
      input.category = readString(body, 'category', { optional: true, max: 100 }) ?? null
    }

    const transaction = await updateTransaction(db, user.id, id, input)
    return sendOk(reply, { transaction })
  })

  app.delete('/transactions/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    await deleteTransaction(db, user.id, id)
    return sendOk(reply, { ok: true })
  })
}

function readLimit(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_LIMIT
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) {
    throw new ValidationError('"limit" must be a positive integer.')
  }
  return Math.min(value, MAX_LIMIT)
}

function readOffset(raw: string | undefined): number {
  if (raw === undefined) return 0
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 0) {
    throw new ValidationError('"offset" must be a non-negative integer.')
  }
  return value
}

// A blank search is treated as no search at all, so clearing the field restores
// the unfiltered list instead of matching everything with an empty pattern.
function readSearch(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined
  const term = raw.trim()
  if (term.length === 0) return undefined
  if (term.length > MAX_SEARCH_LENGTH) {
    throw new ValidationError(`"search" must not exceed ${MAX_SEARCH_LENGTH} characters.`)
  }
  return term
}

function readSort(raw: string | undefined): TransactionSort {
  if (raw === undefined) return 'date_desc'
  if (!isTransactionSort(raw)) {
    throw new ValidationError('"sort" is not a supported ordering.')
  }
  return raw
}
