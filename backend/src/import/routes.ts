// CSV import routes.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import { importTransactions, listImportRuns } from './service.js'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200

export function registerImportRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  // Imports transactions from CSV content into the given account.
  app.post('/import/csv', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const accountId = readString(body, 'accountId', { min: 1, max: 64 })
    const content = readString(body, 'content', { min: 1, max: 5_000_000, trim: false })
    const fileName = readString(body, 'fileName', { optional: true, max: 255 }) ?? null

    const result = await importTransactions(db, user.id, accountId, content, fileName)
    return sendOk(reply, result)
  })

  // Lists past import attempts, newest first.
  app.get('/import/history', async (request, reply) => {
    const user = await requireUser(request, context)
    const query = request.query as Record<string, string | undefined>
    const result = await listImportRuns(db, user.id, {
      limit: readLimit(query.limit),
      offset: readOffset(query.offset),
    })
    return sendOk(reply, result)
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
