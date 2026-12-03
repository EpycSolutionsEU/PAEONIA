// Unit tests for the CSV import parsing helpers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAmount, parseCsvRows, parseDate, parseTransactionCsv } from '../src/import/csv.js'

test('parseCsvRows splits simple rows', () => {
  const rows = parseCsvRows('a,b,c\n1,2,3\n')
  assert.deepEqual(rows, [
    ['a', 'b', 'c'],
    ['1', '2', '3'],
  ])
})

test('parseCsvRows handles quotes, escaped quotes and CRLF', () => {
  const rows = parseCsvRows('name,note\r\n"Doe, John","He said ""hi"""\r\n')
  assert.deepEqual(rows, [
    ['name', 'note'],
    ['Doe, John', 'He said "hi"'],
  ])
})

test('parseCsvRows ignores blank lines and a BOM', () => {
  const rows = parseCsvRows('\uFEFFa,b\n\n1,2\n')
  assert.deepEqual(rows, [
    ['a', 'b'],
    ['1', '2'],
  ])
})

test('parseAmount understands English and German notation', () => {
  assert.equal(parseAmount('1234.56'), '1234.56')
  assert.equal(parseAmount('1.234,56'), '1234.56')
  assert.equal(parseAmount('-12,50'), '-12.50')
  assert.equal(parseAmount('€ 1.000,00'), '1000.00')
  assert.equal(parseAmount('1,234.56'), '1234.56')
})

test('parseAmount rejects non-numeric input', () => {
  assert.equal(parseAmount(''), null)
  assert.equal(parseAmount('abc'), null)
  assert.equal(parseAmount('-'), null)
})

test('parseDate accepts ISO and European formats', () => {
  assert.equal(parseDate('2024-03-05'), '2024-03-05')
  assert.equal(parseDate('05.03.2024'), '2024-03-05')
  assert.equal(parseDate('5/3/2024'), '2024-03-05')
  assert.equal(parseDate('05.03.24'), '2024-03-05')
})

test('parseDate rejects invalid and impossible dates', () => {
  assert.equal(parseDate('2024-02-30'), null)
  assert.equal(parseDate('not-a-date'), null)
})

test('parseTransactionCsv maps German headers and reports bad rows', () => {
  const csv = [
    'Datum,Betrag,Beschreibung,Empfaenger',
    '01.02.2024,"1.234,56",Miete,Vermieter GmbH',
    'kein-datum,10,00,Fehler,X',
    '02.02.2024,abc,Fehler,Y',
    '03.02.2024,"20,00",Kaffee,Cafe',
  ].join('\n')

  const result = parseTransactionCsv(csv)
  assert.equal(result.rows.length, 2)
  assert.equal(result.errors.length, 2)
  assert.deepEqual(result.rows[0], {
    line: 2,
    bookedAt: '2024-02-01',
    amount: '1234.56',
    description: 'Miete',
    counterparty: 'Vermieter GmbH',
    category: null,
  })
})

test('parseTransactionCsv fails when required columns are missing', () => {
  const result = parseTransactionCsv('foo,bar\n1,2\n')
  assert.equal(result.rows.length, 0)
  assert.equal(result.errors.length, 1)
})

test('parseTransactionCsv reports an empty file', () => {
  const result = parseTransactionCsv('')
  assert.equal(result.rows.length, 0)
  assert.equal(result.errors[0]?.line, 0)
})
