// Password, token and secret cryptography.
//
// Passwords are hashed with scrypt using a random per-password salt. Session
// and one-time tokens are random and are stored only as an HMAC-SHA256 hash
// keyed with `AUTH_SECRET`, so a database leak alone does not expose usable
// tokens. Long-lived secrets such as TOTP seeds are encrypted at rest with
// AES-256-GCM.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from 'node:crypto'
import type { ScryptOptions } from 'node:crypto'
import { promisify } from 'node:util'

const scryptAsync = promisify(scrypt) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>

const KEY_LENGTH = 64
const SCRYPT_N = 16_384
const SCRYPT_R = 8
const SCRYPT_P = 1

const ENCRYPTION_CONTEXT = 'paeonia:secret-encryption:v1'
const GCM_IV_LENGTH = 12

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const derived = await scryptAsync(password, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  })
  return [
    'scrypt',
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString('base64url'),
    derived.toString('base64url'),
  ].join('$')
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false
  }
  const n = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  const salt = Buffer.from(parts[4] ?? '', 'base64url')
  const expected = Buffer.from(parts[5] ?? '', 'base64url')
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    salt.length === 0 ||
    expected.length === 0
  ) {
    return false
  }
  const derived = await scryptAsync(password, salt, expected.length, { N: n, r, p })
  return derived.length === expected.length && timingSafeEqual(derived, expected)
}

// Generates a new opaque, URL-safe token with 256 bits of entropy.
export function createSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

// Keyed hash of a token; deterministic for the same token and secret.
export function hashToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('hex')
}

export function hashSessionToken(token: string, secret: string): string {
  return hashToken(token, secret)
}

// Compares two strings without leaking length-independent timing information.
export function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) {
    return false
  }
  return timingSafeEqual(left, right)
}

// Generates a uniformly distributed numeric code (for example an email OTP).
// Rejection sampling avoids the modulo bias of a naive `byte % 10`.
export function createNumericCode(digits = 6): string {
  let code = ''
  while (code.length < digits) {
    for (const byte of randomBytes(digits)) {
      if (byte < 250 && code.length < digits) {
        code += (byte % 10).toString()
      }
    }
  }
  return code
}

const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// Generates a human-friendly backup code in the form `XXXX-XXXX`. The alphabet
// (32 symbols) divides 256 evenly, so `byte % 32` is unbiased.
export function randomBackupCode(): string {
  let raw = ''
  for (const byte of randomBytes(8)) {
    raw += BACKUP_CODE_ALPHABET.charAt(byte % BACKUP_CODE_ALPHABET.length)
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`
}

function deriveEncryptionKey(secret: string): Buffer {
  return createHash('sha256').update(`${ENCRYPTION_CONTEXT}:${secret}`).digest()
}

// Encrypts a secret at rest. Output format: `v1.<iv>.<ciphertext>.<tag>` with
// base64url components.
export function encryptSecret(plaintext: string, secret: string): string {
  const key = deriveEncryptionKey(secret)
  const iv = randomBytes(GCM_IV_LENGTH)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [
    'v1',
    iv.toString('base64url'),
    encrypted.toString('base64url'),
    tag.toString('base64url'),
  ].join('.')
}

// Decrypts a value produced by `encryptSecret`. Returns null for values that
// are malformed or were encrypted with a different secret.
export function decryptSecret(payload: string, secret: string): string | null {
  const parts = payload.split('.')
  if (parts.length !== 4 || parts[0] !== 'v1') {
    return null
  }
  const iv = Buffer.from(parts[1] ?? '', 'base64url')
  const encrypted = Buffer.from(parts[2] ?? '', 'base64url')
  const tag = Buffer.from(parts[3] ?? '', 'base64url')
  if (iv.length !== GCM_IV_LENGTH || tag.length === 0) {
    return null
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', deriveEncryptionKey(secret), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
