// Unit tests for the request-payload validation helpers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ValidationError } from '../src/common/errors.js'
import {
  asRecord,
  readAmount,
  readBoolean,
  readDate,
  readEmail,
  readString,
} from '../src/common/validate.js'

test('asRecord accepts plain objects and rejects arrays and primitives', () => {
  assert.deepEqual(asRecord({ a: 1 }), { a: 1 })
  assert.throws(() => asRecord([]), ValidationError)
  assert.throws(() => asRecord('text'), ValidationError)
  assert.throws(() => asRecord(null), ValidationError)
})

test('readString trims and enforces length bounds', () => {
  assert.equal(readString({ name: '  Ada  ' }, 'name'), 'Ada')
  assert.throws(() => readString({ name: '' }, 'name'), ValidationError)
  assert.throws(() => readString({ name: 'x'.repeat(6) }, 'name', { max: 5 }), ValidationError)
})

test('readString returns undefined for optional absent values', () => {
  assert.equal(readString({}, 'name', { optional: true }), undefined)
})

test('readEmail lowercases and validates the address', () => {
  assert.equal(readEmail({ email: 'USER@Example.COM' }, 'email'), 'user@example.com')
  assert.throws(() => readEmail({ email: 'invalid' }, 'email'), ValidationError)
})

test('readAmount normalizes to two decimals', () => {
  assert.equal(readAmount({ amount: 5 }, 'amount'), '5.00')
  assert.equal(readAmount({ amount: '5.5' }, 'amount'), '5.50')
  assert.throws(() => readAmount({ amount: 'abc' }, 'amount'), ValidationError)
})

test('readDate enforces the YYYY-MM-DD format', () => {
  assert.equal(readDate({ date: '2024-01-31' }, 'date'), '2024-01-31')
  assert.throws(() => readDate({ date: '31.01.2024' }, 'date'), ValidationError)
})

test('readBoolean enforces boolean values', () => {
  assert.equal(readBoolean({ flag: true }, 'flag'), true)
  assert.equal(readBoolean({}, 'flag', { optional: true }), undefined)
  assert.throws(() => readBoolean({ flag: 'yes' }, 'flag'), ValidationError)
})
