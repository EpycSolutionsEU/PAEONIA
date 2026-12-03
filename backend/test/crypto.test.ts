// Unit tests for password hashing and session-token hashing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, hashSessionToken, verifyPassword } from '../src/auth/crypto.js'

test('hashPassword produces a scrypt hash that verifies', async () => {
  const hash = await hashPassword('correct horse battery staple')
  assert.match(hash, /^scrypt\$16384\$8\$1\$/)
  assert.equal(await verifyPassword('correct horse battery staple', hash), true)
})

test('verifyPassword rejects a wrong password', async () => {
  const hash = await hashPassword('secret-one')
  assert.equal(await verifyPassword('secret-two', hash), false)
})

test('verifyPassword rejects malformed stored values', async () => {
  assert.equal(await verifyPassword('x', 'not-a-valid-hash'), false)
})

test('hashSessionToken is deterministic and keyed', () => {
  const a = hashSessionToken('token', 'secret-a')
  const b = hashSessionToken('token', 'secret-a')
  const c = hashSessionToken('token', 'secret-b')
  assert.equal(a, b)
  assert.notEqual(a, c)
})
