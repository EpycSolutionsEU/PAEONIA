// CSV import routes.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { sendOk } from '../common/http.js'
import { asRecord, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import { importTransactions } from './service.js'

export function registerImportRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  // Imports transactions from CSV content into the given account.
  app.post('/import/csv', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const accountId = readString(body, 'accountId', { min: 1, max: 64 })
    const content = readString(body, 'content', { min: 1, max: 5_000_000, trim: false })

    const result = await importTransactions(db, user.id, accountId, content)
    return sendOk(reply, result)
  })
}
