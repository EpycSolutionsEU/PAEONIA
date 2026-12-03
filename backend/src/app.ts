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
import type { AppContext } from './types.js'
import { AppError } from './common/errors.js'
import { sendError } from './common/http.js'
import { registerHealthRoutes } from './health/routes.js'
import { registerAuthRoutes } from './auth/routes.js'
import { registerAccountRoutes } from './accounts/routes.js'
import { registerTransactionRoutes } from './transactions/routes.js'
import { registerImportRoutes } from './import/routes.js'

export async function buildApp(context: AppContext): Promise<FastifyInstance> {
  const { config } = context

  const app = Fastify({
    logger: config.nodeEnv === 'test' ? false : { level: config.isProduction ? 'info' : 'debug' },
    genReqId: () => randomUUID(),
    trustProxy: config.isProduction,
    bodyLimit: 6 * 1024 * 1024,
  })

  await app.register(cookie)
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  })

  app.setNotFoundHandler((request, reply) =>
    sendError(reply, 404, 'not_found', 'The requested resource was not found.', request.id),
  )

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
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
  registerAccountRoutes(app, context)
  registerTransactionRoutes(app, context)
  registerImportRoutes(app, context)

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
