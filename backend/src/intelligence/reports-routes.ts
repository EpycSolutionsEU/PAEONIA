// Intelligence report routes.
//
// Three read-only endpoints expose the deterministic reports behind the
// intelligence pages: the period findings, the period comparison and the data
// quality inventory. Every route requires an authenticated user and reports
// only on that user's own data; none of them changes any data.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { sendOk } from '../common/http.js'
import { requireUser } from '../auth/guard.js'
import { readMonths } from '../dashboard/routes.js'
import { getAnalysisReport, getDataQualityReport, getInsightsReport } from './reports.js'

const DEFAULT_MONTHS = 6

export function registerIntelligenceReportRoutes(
  app: FastifyInstance,
  context: AppContext,
): void {
  const { db } = context

  app.get('/intelligence/insights', async (request, reply) => {
    const user = await requireUser(request, context)
    const query = request.query as Record<string, string | undefined>
    const report = await getInsightsReport(db, user.id, readMonths(query.months, DEFAULT_MONTHS))
    return sendOk(reply, { report })
  })

  app.get('/intelligence/analysis', async (request, reply) => {
    const user = await requireUser(request, context)
    const query = request.query as Record<string, string | undefined>
    const report = await getAnalysisReport(db, user.id, readMonths(query.months, DEFAULT_MONTHS))
    return sendOk(reply, { report })
  })

  // The data quality inventory covers the whole history, so it takes no period.
  app.get('/intelligence/data-quality', async (request, reply) => {
    const user = await requireUser(request, context)
    const report = await getDataQualityReport(db, user.id)
    return sendOk(reply, { report })
  })
}
