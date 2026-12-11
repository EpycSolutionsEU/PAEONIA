// Import routes.
//
// The upload travels as base64 inside the JSON body, because the same two
// endpoints accept text (CSV) and binary files (PDF, XLSX). The format is not
// part of the request: it is detected from the file's signature.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { ValidationError } from '../common/errors.js'
import { sendOk } from '../common/http.js'
import { asRecord, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import { commitImport, listImportRuns, previewImport } from './service.js'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200

// Roughly 6 MB of file data, which is what the request body limit allows once
// base64 adds its third.
const MAX_CONTENT_LENGTH = 8_000_000
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

export function registerImportRoutes(app: FastifyInstance, context: AppContext): void {
  const { db } = context

  // Reads an uploaded CSV, XLSX or PDF file and reports the bookings it
  // recognises. Nothing is stored.
  app.post('/import/preview', async (request, reply) => {
    await requireUser(request, context)
    const body = asRecord(request.body)
    const preview = await previewImport(readContent(body))
    return sendOk(reply, preview)
  })

  // Reads the same upload again and stores the recognised bookings.
  app.post('/import/commit', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const accountId = readString(body, 'accountId', { min: 1, max: 64 })
    const fileName = readString(body, 'fileName', { optional: true, max: 255 }) ?? null

    const result = await commitImport(db, user.id, accountId, readContent(body), fileName)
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

// Reads the base64-encoded upload out of the body. Rejecting anything that is
// not base64 keeps a plain-text body from being decoded into nonsense.
function readContent(body: Record<string, unknown>): Uint8Array {
  const content = readString(body, 'content', {
    min: 1,
    max: MAX_CONTENT_LENGTH,
    trim: false,
  })
  if (!BASE64.test(content)) {
    throw new ValidationError('"content" must be base64-encoded file data.')
  }
  const bytes = Buffer.from(content, 'base64')
  if (bytes.length === 0) {
    throw new ValidationError('"content" must be base64-encoded file data.')
  }
  return new Uint8Array(bytes)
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
