// HTTP response helpers.
//
// The API uses a uniform envelope:
//   success: { success: true, data }
//   error:   { success: false, error, code, requestId }
// All responses are sent with `Cache-Control: no-store`.
import type { FastifyReply } from 'fastify'

export interface ApiSuccess<T> {
  success: true
  data: T
}

export interface ApiErrorBody {
  success: false
  error: string
  code: string
  requestId: string
}

export function sendOk<T>(reply: FastifyReply, data: T, statusCode = 200): FastifyReply {
  const body: ApiSuccess<T> = { success: true, data }
  return reply.status(statusCode).header('Cache-Control', 'no-store').send(body)
}

export function sendError(
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
  requestId: string,
): FastifyReply {
  const body: ApiErrorBody = { success: false, error: message, code, requestId }
  return reply.status(statusCode).header('Cache-Control', 'no-store').send(body)
}
