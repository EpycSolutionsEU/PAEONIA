// Data management routes.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readBoolean } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import { deleteAllData, exportData, getDataOverview } from './service.js'

export function registerDataRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  // An honest inventory of the financial records the account holds.
  app.get('/data/overview', async (request, reply) => {
    const user = await requireUser(request, context)
    const overview = await getDataOverview(db, user.id)
    return sendOk(reply, { overview })
  })

  // The full transaction history as CSV content.
  app.get('/data/export', async (request, reply) => {
    const user = await requireUser(request, context)
    const exported = await exportData(db, user.id)
    return sendOk(reply, exported)
  })

  // Removes every financial record of the account. The confirmation flag has to
  // be set explicitly, so a stray request can never trigger the deletion.
  app.delete('/data', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    if (!readBoolean(body, 'confirm')) {
      throw new ValidationError('"confirm" must be true to delete all data.')
    }
    const deleted = await deleteAllData(db, user.id)
    return sendOk(reply, { deleted })
  })
}
