// Unit tests for the data management helpers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTransactionsCsv } from '../src/data/service.js'

test('buildTransactionsCsv writes only the header for an empty export', () => {
  assert.equal(
    buildTransactionsCsv([]),
    'date,amount,description,counterparty,category,account,currency,source\r\n',
  )
})

test('buildTransactionsCsv writes one row per booking and leaves nulls empty', () => {
  const csv = buildTransactionsCsv([
    {
      bookedAt: '2026-01-15',
      amount: '-12.34',
      description: 'Coffee',
      counterparty: null,
      category: 'Food',
      currency: 'EUR',
      accountName: 'Giro',
      source: 'manual',
    },
  ])

  assert.deepEqual(csv.split('\r\n'), [
    'date,amount,description,counterparty,category,account,currency,source',
    '2026-01-15,-12.34,Coffee,,Food,Giro,EUR,manual',
    '',
  ])
})

test('buildTransactionsCsv quotes fields with separators, quotes or line breaks', () => {
  const csv = buildTransactionsCsv([
    {
      bookedAt: '2026-02-01',
      amount: '5.00',
      description: 'Lunch, "large"',
      counterparty: 'Café\nZentral',
      category: null,
      currency: null,
      accountName: 'Cash',
      source: 'imported',
    },
  ])

  const lines = csv.split('\r\n')
  assert.equal(lines[1], '2026-02-01,5.00,"Lunch, ""large""","Café\nZentral",,Cash,,imported')
})
