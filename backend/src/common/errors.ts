// Typed application errors that map to HTTP status codes and stable error codes.
//
// The API never leaks internal error details: only `AppError` messages are sent
// to clients; unexpected errors produce a generic message and a request id.
export class AppError extends Error {
  readonly statusCode: number
  readonly code: string

  constructor(statusCode: number, code: string, message: string) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.code = code
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, 'validation_error', message)
    this.name = 'ValidationError'
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication is required.') {
    super(401, 'unauthorized', message)
    this.name = 'UnauthorizedError'
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'The request is not allowed.') {
    super(403, 'forbidden', message)
    this.name = 'ForbiddenError'
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'The requested resource was not found.') {
    super(404, 'not_found', message)
    this.name = 'NotFoundError'
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, 'conflict', message)
    this.name = 'ConflictError'
  }
}

// Used by the authentication rate limiter. Carries the number of seconds the
// client should wait before retrying (surfaced as a `Retry-After` header).
export class TooManyRequestsError extends AppError {
  readonly retryAfterSeconds: number

  constructor(message = 'Too many attempts. Please try again later.', retryAfterSeconds = 60) {
    super(429, 'too_many_requests', message)
    this.name = 'TooManyRequestsError'
    this.retryAfterSeconds = retryAfterSeconds
  }
}
