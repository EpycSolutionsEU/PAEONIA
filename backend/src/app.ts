// Fastify application factory.
//
// The application is created from an explicit runtime context so that it can be
// built in tests without binding to a real port. Cross-cutting concerns live
// here: request ids, cookies, CORS, the uniform error envelope and route
// registration.
import { randomUUID } from 'node:crypto'
import Fastify, { type FastifyInstance } from 'fastify'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import type { AppContext, AppDependencies } from './types.js'
import { AppError, TooManyRequestsError } from './common/errors.js'
import { sendError } from './common/http.js'
import { createMailer } from './auth/mailer.js'
import { createRateLimiter } from './auth/rate-limit.js'
import { registerHealthRoutes } from './health/routes.js'
import { registerAuthRoutes } from './auth/routes.js'
import { registerProfileRoutes } from './auth/profile-routes.js'
import { registerOAuthRoutes } from './auth/oauth/routes.js'
import { registerAdminRoutes } from './admin/routes.js'
import { registerAccountRoutes } from './accounts/routes.js'
import { registerTransactionRoutes } from './transactions/routes.js'
import { registerImportRoutes } from './import/routes.js'
import { registerDataRoutes } from './data/routes.js'
import { registerDashboardRoutes } from './dashboard/routes.js'
import { registerAnalyticsRoutes } from './analytics/routes.js'
import { registerIntelligenceRoutes } from './intelligence/routes.js'
import { registerIntelligenceReportRoutes } from './intelligence/reports-routes.js'
import { createBankProvider } from './banking/registry.js'
import { registerBankingRoutes } from './banking/routes.js'

export async function buildApp(dependencies: AppDependencies): Promise<FastifyInstance> {
  const { config } = dependencies

  const app = Fastify({
    logger: config.nodeEnv === 'test' ? false : { level: config.isProduction ? 'info' : 'debug' },
    genReqId: () => randomUUID(),
    trustProxy: config.isProduction,
    // The import upload travels as base64 inside the JSON body, so the limit
    // has to cover the encoding overhead on top of the file itself.
    bodyLimit: 10 * 1024 * 1024,
  })

  // The mailer and rate limiter need a logger; the Fastify instance provides one
  // that also carries the request id when used inside a request.
  const context: AppContext = {
    ...dependencies,
    mailer: createMailer(config, app.log),
    rateLimiter: createRateLimiter(config.rateLimit),
  }

  await app.register(cookie)
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })

  // Providers that use `response_mode=form_post` (Apple) deliver the OAuth
  // callback as an urlencoded form POST. The parser is added here so no extra
  // dependency is needed; the JSON-first routes are unaffected.
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_request, body, done) => {
      try {
        const params = new URLSearchParams(typeof body === 'string' ? body : '')
        const record: Record<string, string> = {}
        for (const [key, value] of params) {
          record[key] = value
        }
        done(null, record)
      } catch (error) {
        done(error as Error)
      }
    },
  )

  app.setNotFoundHandler((request, reply) =>
    sendError(reply, 404, 'not_found', 'The requested resource was not found.', request.id),
  )

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      if (error instanceof TooManyRequestsError) {
        reply.header('Retry-After', String(error.retryAfterSeconds))
      }
      return sendError(reply, error.statusCode, error.code, error.message, request.id)
    }
    // Malformed JSON and other client mistakes surface with a 4xx status code.
    const statusCode = readStatusCode(error)
    if (statusCode >= 400 && statusCode < 500) {
      return sendError(reply, statusCode, 'bad_request', 'The request could not be processed.', request.id)
    }
    request.log.error({ err: error }, 'Unhandled error')
    return sendError(
      reply,
      500,
      'internal_error',
      'An unexpected error occurred.',
      request.id,
    )
  })

  registerHealthRoutes(app, context)
  registerAuthRoutes(app, context)
  registerProfileRoutes(app, context)
  registerOAuthRoutes(app, context)
  registerAdminRoutes(app, context)
  registerAccountRoutes(app, context)
  registerTransactionRoutes(app, context)
  registerImportRoutes(app, context)
  registerDataRoutes(app, context)
  registerDashboardRoutes(app, context)
  registerAnalyticsRoutes(app, context)
  registerIntelligenceRoutes(app, context)
  registerIntelligenceReportRoutes(app, context)
  registerBankingRoutes(app, context, createBankProvider(config))

  return app
}

// Safely extracts a Fastify-style `statusCode` from an unknown error value.
function readStatusCode(error: unknown): number {
  if (typeof error === 'object' && error !== null && 'statusCode' in error) {
    const value = (error as { statusCode?: unknown }).statusCode
    if (typeof value === 'number') {
      return value
    }
  }
  return 500
}
