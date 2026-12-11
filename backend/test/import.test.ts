// Unit tests for format detection, decoding and the PDF/XLSX import parsers.
//
// Everything tested here is pure or in-memory, so no database is involved. The
// XLSX case builds its own workbook with the same library the parser reads
// with, which round-trips real cell types instead of hand-written XML.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import { detectDelimiter, parseDate, parseTransactionCsv } from '../src/import/csv.js'
import { detectImportFormat } from '../src/import/detect.js'
import { parseStatementText } from '../src/import/pdf.js'
import { decodeBytes } from '../src/import/text.js'
import { parseTransactionXlsx } from '../src/import/xlsx.js'

const text = (value: string): Uint8Array => new TextEncoder().encode(value)

test('detectImportFormat reads the PDF and ZIP signatures', () => {
  assert.equal(detectImportFormat(text('%PDF-1.7\n...')), 'pdf')
  assert.equal(detectImportFormat(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14])), 'xlsx')
})

test('detectImportFormat falls back to csv', () => {
  assert.equal(detectImportFormat(text('date,amount\n2024-02-01,10.00\n')), 'csv')
  // Too short to carry a signature.
  assert.equal(detectImportFormat(new Uint8Array([0x25, 0x50])), 'csv')
})

test('decodeBytes reads UTF-8 unchanged', () => {
  assert.equal(decodeBytes(text('Miete für Müller')), 'Miete für Müller')
})

test('decodeBytes falls back to Windows-1252', () => {
  // "Müller" in Windows-1252: the umlaut is a single 0xFC byte.
  const bytes = new Uint8Array([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72])
  assert.equal(decodeBytes(bytes), 'Müller')
})

test('detectDelimiter recognises semicolon, comma and tab', () => {
  assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';')
  assert.equal(detectDelimiter('a,b,c\n1,2,3'), ',')
  assert.equal(detectDelimiter('a\tb\tc\n1\t2\t3'), '\t')
})

test('detectDelimiter ignores separators inside quotes', () => {
  assert.equal(detectDelimiter('"a,b,c";d\n1;2'), ';')
})

test('parseTransactionCsv reads a semicolon file with German headers', () => {
  const csv = ['Datum;Betrag;Verwendungszweck', '05.03.2024;"1.234,56";Miete'].join('\n')
  const result = parseTransactionCsv(csv)
  assert.equal(result.errors.length, 0)
  assert.deepEqual(result.rows[0], {
    line: 2,
    bookedAt: '2024-03-05',
    amount: '1234.56',
    description: 'Miete',
    counterparty: null,
    category: null,
  })
})

test('parseDate tolerates a trailing time component', () => {
  assert.equal(parseDate('2026-01-06 23:26:24'), '2026-01-06')
  assert.equal(parseDate('2026-01-06T23:26:24Z'), '2026-01-06')
  assert.equal(parseDate('06.01.2026 23:26'), '2026-01-06')
  assert.equal(parseDate('not a date 23:26'), null)
})

test('parseTransactionCsv reads a Revolut export with timestamped dates', () => {
  // Revolut names its date columns with extra wording ("Datum des Beginns")
  // and dates every booking with a time. A cancelled booking has no completion
  // timestamp, so the start date has to carry it.
  const csv = [
    'Art,Produkt,Datum des Beginns,Datum des Abschlusses,Beschreibung,Betrag,Gebühr,Währung,Status,Kontostand',
    "Kartenbezahlung,Giro,2026-01-06 23:26:35,2026-01-07 09:45:18,McDonald's,-13.24,0.00,EUR,ABGESCHLOSSEN,1.00",
    'Kartenbezahlung,Giro,2026-02-08 15:51:23,,Canva,-1.20,0.00,EUR,STORNIERT,',
  ].join('\n')
  const result = parseTransactionCsv(csv)
  assert.equal(result.errors.length, 0)
  assert.deepEqual(result.rows[0], {
    line: 2,
    bookedAt: '2026-01-06',
    amount: '-13.24',
    description: "McDonald's",
    counterparty: null,
    category: null,
  })
  assert.equal(result.rows[1]?.bookedAt, '2026-02-08')
  assert.equal(result.rows[1]?.amount, '-1.20')
})

test('parseStatementText reads dated statement lines', () => {
  const statement = [
    'Kontoauszug Nr. 3/2024',
    'IBAN DE89 3704 0044 0532 0130 00',
    '01.02.2024 Miete Vermieter GmbH -1.234,56',
    '02.02.2024 03.02.2024 Gehalt Arbeitgeber 3.500,00',
    '05.02.2024 Kartenzahlung 12,50-',
  ].join('\n')

  const result = parseStatementText(statement)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(
    result.rows.map((row) => [row.line, row.bookedAt, row.amount, row.description]),
    [
      [3, '2024-02-01', '-1234.56', 'Miete Vermieter GmbH'],
      [4, '2024-02-02', '3500.00', 'Gehalt Arbeitgeber'],
      [5, '2024-02-05', '-12.50', 'Kartenzahlung'],
    ],
  )
})

test('parseStatementText skips balance lines and undated noise', () => {
  const statement = [
    '03.02.2024 Saldo 5.432,10',
    '04.02.2024 Alter Kontostand 1.000,00',
    'keine Buchung',
  ].join('\n')

  const result = parseStatementText(statement)
  assert.deepEqual(result.rows, [])
  assert.deepEqual(result.errors, [])
})

test('parseStatementText reports a dated line without an amount', () => {
  const result = parseStatementText('04.02.2024 Kontofuehrungsgebuehr')
  assert.equal(result.rows.length, 0)
  assert.deepEqual(result.errors, [
    { line: 1, message: 'No amount was recognised on this line.' },
  ])
})

test('parseTransactionXlsx maps the first worksheet through the CSV row mapper', async () => {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Umsätze')
  sheet.addRow(['Datum', 'Betrag', 'Verwendungszweck', 'Empfänger'])
  sheet.addRow([new Date(Date.UTC(2024, 1, 1)), -1234.56, 'Miete', 'Vermieter GmbH'])
  sheet.addRow([new Date(Date.UTC(2024, 1, 2)), 3500, 'Gehalt', 'Arbeitgeber AG'])
  sheet.addRow([null, null, null, null])
  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer())

  const result = await parseTransactionXlsx(bytes)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(
    result.rows.map((row) => [row.bookedAt, row.amount, row.description, row.counterparty]),
    [
      ['2024-02-01', '-1234.56', 'Miete', 'Vermieter GmbH'],
      ['2024-02-02', '3500.00', 'Gehalt', 'Arbeitgeber AG'],
    ],
  )
})

test('parseTransactionXlsx reports a workbook without any rows', async () => {
  const workbook = new ExcelJS.Workbook()
  workbook.addWorksheet('Leer')
  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer())
  const result = await parseTransactionXlsx(bytes)
  assert.equal(result.rows.length, 0)
  assert.equal(result.errors[0]?.message, 'The file is empty.')
})
