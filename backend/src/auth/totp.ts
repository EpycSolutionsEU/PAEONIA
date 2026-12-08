// Time-based one-time passwords (RFC 6238) with base32 encoding (RFC 4648).
//
// Implemented with `node:crypto` only: HMAC-SHA1, a 30 second time step and six
// digits, which is the interoperable default supported by every authenticator
// app. The seed is stored base32-encoded; the QR/otpauth URI is built here.
import { createHmac, randomBytes } from 'node:crypto'
import { constantTimeEqual } from './crypto.js'

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const TIME_STEP_SECONDS = 30
const DIGITS = 6
const DEFAULT_WINDOW = 1

export function base32Encode(buffer: Buffer): string {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of buffer) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return output
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/\s/g, '').replace(/=+$/g, '')
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char)
    if (index === -1) {
      throw new Error('Invalid base32 character.')
    }
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

// Generates a new 160-bit seed, base32-encoded (the recommended TOTP size).
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20))
}

function hotp(secret: Buffer, counter: number): string {
  const buffer = Buffer.alloc(8)
  buffer.writeBigUInt64BE(BigInt(counter))
  const hmac = createHmac('sha1', secret).update(buffer).digest()
  const offset = hmac[hmac.length - 1]! & 0x0f
  const binary =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff)
  return (binary % 10 ** DIGITS).toString().padStart(DIGITS, '0')
}

export function totpAt(secretBase32: string, timeMs: number): string {
  const counter = Math.floor(timeMs / 1000 / TIME_STEP_SECONDS)
  return hotp(base32Decode(secretBase32), counter)
}

// Verifies a TOTP code, tolerating a small clock drift on both sides.
export function verifyTotp(
  secretBase32: string,
  code: string,
  options: { window?: number; timeMs?: number } = {},
): boolean {
  const normalized = code.replace(/\s/g, '')
  if (!/^\d{6}$/.test(normalized)) {
    return false
  }
  let secret: Buffer
  try {
    secret = base32Decode(secretBase32)
  } catch {
    return false
  }
  const window = options.window ?? DEFAULT_WINDOW
  const timeMs = options.timeMs ?? Date.now()
  const baseCounter = Math.floor(timeMs / 1000 / TIME_STEP_SECONDS)
  for (let offset = -window; offset <= window; offset += 1) {
    if (constantTimeEqual(hotp(secret, baseCounter + offset), normalized)) {
      return true
    }
  }
  return false
}

// Builds the `otpauth://` URI that authenticator apps consume (usually rendered
// as a QR code by the client).
export function buildOtpauthUri(options: {
  secret: string
  accountName: string
  issuer: string
}): string {
  const label = encodeURIComponent(`${options.issuer}:${options.accountName}`)
  const params = new URLSearchParams({
    secret: options.secret,
    issuer: options.issuer,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(TIME_STEP_SECONDS),
  })
  return `otpauth://totp/${label}?${params.toString()}`
}
