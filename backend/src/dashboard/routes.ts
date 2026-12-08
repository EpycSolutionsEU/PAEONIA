// Dashboard routes.
//
// A single read-only endpoint exposes the period based aggregation the
// dashboard renders. It is derived entirely from the user's own accounts and
// transactions; there is no cached or precomputed state.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { requireUser } from '../auth/guard.js'
import { getDashboardSummary } from './service.js'

const DEFAULT_MONTHS = 6
const MAX_MONTHS = 24

export function registerDashboardRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  app.get('/dashboard', async (request, reply) => {
    const user = await requireUser(request, context)
    const query = request.query as Record<string, string | undefined>
    const summary = await getDashboardSummary(db, user.id, readMonths(query.months))
    return sendOk(reply, { summary })
  })
}

function readMonths(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_MONTHS
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1) {
    throw new ValidationError('"months" must be a positive integer.')
  }
  return Math.min(value, MAX_MONTHS)
}
