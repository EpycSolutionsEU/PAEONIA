// Unit tests for the authentication security building blocks: secret
// encryption, code generation, TOTP (RFC 6238) and the rate limiter.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  constantTimeEqual,
  createNumericCode,
  decryptSecret,
  encryptSecret,
  hashToken,
  randomBackupCode,
} from '../src/auth/crypto.js'
import { base32Decode, base32Encode, generateTotpSecret, totpAt, verifyTotp } from '../src/auth/totp.js'
import { createRateLimiter } from '../src/auth/rate-limit.js'

test('encryptSecret round-trips through decryptSecret', () => {
  const encrypted = encryptSecret('JBSWY3DPEHPK3PXP', 'a-secret')
  assert.match(encrypted, /^v1\./)
  assert.notEqual(encrypted, 'JBSWY3DPEHPK3PXP')
  assert.equal(decryptSecret(encrypted, 'a-secret'), 'JBSWY3DPEHPK3PXP')
})

test('decryptSecret fails closed for a wrong secret or malformed input', () => {
  const encrypted = encryptSecret('payload', 'right-secret')
  assert.equal(decryptSecret(encrypted, 'wrong-secret'), null)
  assert.equal(decryptSecret('not-encrypted', 'right-secret'), null)
  assert.equal(decryptSecret('v1.bad.bad.bad', 'right-secret'), null)
})

test('createNumericCode returns the requested number of digits', () => {
  const code = createNumericCode(6)
  assert.match(code, /^\d{6}$/)
  assert.match(createNumericCode(8), /^\d{8}$/)
})

test('randomBackupCode uses an unambiguous alphabet', () => {
  const code = randomBackupCode()
  assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/)
})

test('hashToken is deterministic and keyed', () => {
  assert.equal(hashToken('x', 's'), hashToken('x', 's'))
  assert.notEqual(hashToken('x', 's'), hashToken('x', 'other'))
})

test('constantTimeEqual compares values correctly', () => {
  assert.equal(constantTimeEqual('abc', 'abc'), true)
  assert.equal(constantTimeEqual('abc', 'abd'), false)
  assert.equal(constantTimeEqual('abc', 'abcd'), false)
})

test('base32 round-trips and generates a 160-bit seed', () => {
  const buffer = Buffer.from('12345678901234567890', 'ascii')
  assert.equal(base32Decode(base32Encode(buffer)).toString('ascii'), '12345678901234567890')
  assert.equal(generateTotpSecret().length, 32)
})

test('totpAt matches the RFC 6238 test vector', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
  assert.equal(totpAt(secret, 59_000), '287082')
})

test('verifyTotp accepts the current step and tolerates one step of drift', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
  const now = 59_000
  assert.equal(verifyTotp(secret, '287082', { timeMs: now }), true)
  // One step earlier and later are still accepted.
  assert.equal(verifyTotp(secret, totpAt(secret, now - 30_000), { timeMs: now }), true)
  assert.equal(verifyTotp(secret, totpAt(secret, now + 30_000), { timeMs: now }), true)
})

test('verifyTotp rejects malformed input and out-of-window codes', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
  assert.equal(verifyTotp(secret, 'abcdef', { timeMs: 59_000 }), false)
  assert.equal(verifyTotp(secret, '12345', { timeMs: 59_000 }), false)
  assert.equal(verifyTotp(secret, totpAt(secret, 59_000), { timeMs: 59_000 + 5 * 60_000 }), false)
})

test('rate limiter allows up to the limit then blocks within the window', () => {
  let now = 0
  const limiter = createRateLimiter({ windowSeconds: 60, maxAttempts: 3, now: () => now })
  assert.equal(limiter.consume('login:1.2.3.4').allowed, true)
  assert.equal(limiter.consume('login:1.2.3.4').allowed, true)
  assert.equal(limiter.consume('login:1.2.3.4').allowed, true)
  const blocked = limiter.consume('login:1.2.3.4')
  assert.equal(blocked.allowed, false)
  assert.ok(blocked.retryAfterSeconds > 0)
  // A different key is unaffected.
  assert.equal(limiter.consume('login:5.6.7.8').allowed, true)
  // After the window elapses the key is free again.
  now = 61_000
  assert.equal(limiter.consume('login:1.2.3.4').allowed, true)
})

test('rate limiter reset clears a key immediately', () => {
  const limiter = createRateLimiter({ windowSeconds: 60, maxAttempts: 1 })
  assert.equal(limiter.consume('k').allowed, true)
  assert.equal(limiter.consume('k').allowed, false)
  limiter.reset('k')
  assert.equal(limiter.consume('k').allowed, true)
})
