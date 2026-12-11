// Analytics routes.
//
// The analytics area answers the same question as the dashboard — how the
// user's money moved over a period — but presents the underlying lists in full
// instead of trimmed to a compact dashboard panel. It reuses the dashboard's
// deterministic aggregation; nothing is cached or precomputed.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { sendOk } from '../common/http.js'
import { requireUser } from '../auth/guard.js'
import { getAnalyticsSummary } from '../dashboard/service.js'
import { readMonths } from '../dashboard/routes.js'

const DEFAULT_MONTHS = 12

export function registerAnalyticsRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  app.get('/analytics', async (request, reply) => {
    const user = await requireUser(request, context)
    const query = request.query as Record<string, string | undefined>
    const summary = await getAnalyticsSummary(db, user.id, readMonths(query.months, DEFAULT_MONTHS))
    return sendOk(reply, { summary })
  })
}
