// Minimal request-payload validation helpers.
//
// They read values from an unknown JSON body and throw `ValidationError` with a
// clear message when a value is missing or malformed. No external schema library
// is used to keep the dependency surface small.
import { ValidationError } from './errors.js'

export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError('Request body must be a JSON object.')
  }
  return value as Record<string, unknown>
}

interface StringOptions {
  min?: number
  max?: number
  optional?: boolean
  trim?: boolean
}

export function readString(
  record: Record<string, unknown>,
  key: string,
  options: StringOptions & { optional: true },
): string | undefined
export function readString(
  record: Record<string, unknown>,
  key: string,
  options?: StringOptions,
): string
export function readString(
  record: Record<string, unknown>,
  key: string,
  options: StringOptions = {},
): string | undefined {
  const raw = record[key]
  if (raw === undefined || raw === null) {
    if (options.optional) {
      return undefined
    }
    throw new ValidationError(`"${key}" is required.`)
  }
  if (typeof raw !== 'string') {
    throw new ValidationError(`"${key}" must be a string.`)
  }
  const value = options.trim === false ? raw : raw.trim()
  const min = options.min ?? (options.optional ? 0 : 1)
  const max = options.max ?? 1000
  if (value.length < min) {
    throw new ValidationError(`"${key}" must be at least ${min} characters long.`)
  }
  if (value.length > max) {
    throw new ValidationError(`"${key}" must be at most ${max} characters long.`)
  }
  return value
}

export function readEmail(record: Record<string, unknown>, key: string): string {
  const value = readString(record, key, { max: 254 })
  const email = value.toLowerCase()
  // Pragmatic single-line check; full RFC 5322 validation is intentionally avoided.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError(`"${key}" must be a valid email address.`)
  }
  return email
}

export function readBoolean(
  record: Record<string, unknown>,
  key: string,
  options: { optional: true },
): boolean | undefined
export function readBoolean(
  record: Record<string, unknown>,
  key: string,
  options?: { optional?: boolean },
): boolean
export function readBoolean(
  record: Record<string, unknown>,
  key: string,
  options: { optional?: boolean } = {},
): boolean | undefined {
  const raw = record[key]
  if (raw === undefined || raw === null) {
    if (options.optional) {
      return undefined
    }
    throw new ValidationError(`"${key}" is required.`)
  }
  if (typeof raw !== 'boolean') {
    throw new ValidationError(`"${key}" must be a boolean.`)
  }
  return raw
}

export function readAmount(record: Record<string, unknown>, key: string): string {
  const raw = record[key]
  if (raw === undefined || raw === null) {
    throw new ValidationError(`"${key}" is required.`)
  }
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN
  if (!Number.isFinite(value)) {
    throw new ValidationError(`"${key}" must be a valid amount.`)
  }
  // Amounts are stored as numeric strings with two decimals to preserve accuracy.
  return value.toFixed(2)
}

export function readDate(record: Record<string, unknown>, key: string): string {
  const value = readString(record, key, { max: 10 })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError(`"${key}" must be a date in the format YYYY-MM-DD.`)
  }
  const parsed = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`"${key}" must be a valid date.`)
  }
  return value
}
