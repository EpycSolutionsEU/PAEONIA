// CSV parsing helpers for transaction import.
//
// The parser is intentionally small and dependency-free. It handles quoted
// fields, escaped quotes, CRLF/LF line endings and the separators bank exports
// use (comma, semicolon, tab), and maps a flexible set of (German and English)
// column headers.
//
// All functions in this module are pure so they can be unit tested without a
// database. The row mapper is also shared with the spreadsheet importer, so a
// table coming out of an XLSX file is read exactly like a CSV table.

export interface ParsedImportRow {
  line: number
  bookedAt: string
  amount: string
  description: string | null
  counterparty: string | null
  category: string | null
}

export interface ImportParseError {
  line: number
  message: string
}

export interface ParsedImport {
  rows: ParsedImportRow[]
  errors: ImportParseError[]
}

// Splits delimited text into rows of raw string fields.
export function parseCsvRows(input: string, delimiter = ','): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let index = 0

  while (index < text.length) {
    const char = text[index]
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 2
          continue
        }
        inQuotes = false
        index += 1
        continue
      }
      field += char
      index += 1
      continue
    }
    if (char === '"') {
      inQuotes = true
      index += 1
      continue
    }
    if (char === delimiter) {
      row.push(field)
      field = ''
      index += 1
      continue
    }
    if (char === '\r') {
      index += 1
      continue
    }
    if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      index += 1
      continue
    }
    field += char
    index += 1
  }

  // Flush the final field/row unless the input ended with a newline.
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  // Drop rows that contain no non-empty field (blank lines).
  return rows.filter((candidate) => candidate.some((value) => value.trim() !== ''))
}

// The separators a bank export realistically uses.
const DELIMITERS = [',', ';', '\t'] as const

// Guesses the field separator from the first non-empty line by counting the
// candidates outside of quoted fields. Falls back to a comma when no candidate
// occurs at all, which keeps the behaviour for single-column files.
export function detectDelimiter(input: string): string {
  const line = input
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .find((candidate) => candidate.trim() !== '')
  if (line === undefined) return ','

  const counts = new Map<string, number>()
  let inQuotes = false
  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes
      continue
    }
    if (inQuotes) continue
    counts.set(char, (counts.get(char) ?? 0) + 1)
  }

  let best = ','
  let bestCount = 0
  for (const delimiter of DELIMITERS) {
    const count = counts.get(delimiter) ?? 0
    if (count > bestCount) {
      best = delimiter
      bestCount = count
    }
  }
  return bestCount === 0 ? ',' : best
}

type FieldName = 'bookedAt' | 'amount' | 'description' | 'counterparty' | 'category'

const HEADER_ALIASES: Record<FieldName, string[]> = {
  bookedAt: [
    'bookedat',
    'date',
    'datum',
    'bookingdate',
    'buchungstag',
    'valuedate',
    'wertstellung',
    'transactiondate',
  ],
  amount: ['amount', 'betrag', 'value', 'wert', 'umsatz'],
  description: ['description', 'beschreibung', 'text', 'verwendungszweck', 'purpose', 'details'],
  counterparty: [
    'counterparty',
    'payee',
    'empfaenger',
    'beguenstigter',
    'auftraggeber',
    'name',
  ],
  category: ['category', 'kategorie'],
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '')
}

// Maps a header row to the known fields. Exact names win first, so a longer
// header is never mistaken for a shorter alias (a value-date column must not be
// read as the amount). Fields still unset afterwards fall back to a prefix
// match, which covers headers that carry extra wording such as
// "Datum des Beginns" or "Betrag in EUR". A column is only ever assigned to one
// field.
function mapHeader(headerRow: string[]): Partial<Record<FieldName, number>> {
  const normalized = headerRow.map(normalizeHeader)
  const mapping: Partial<Record<FieldName, number>> = {}
  const claimed = new Set<number>()
  const fields = Object.keys(HEADER_ALIASES) as FieldName[]

  for (const field of fields) {
    const aliases = HEADER_ALIASES[field]
    const position = normalized.findIndex(
      (value, index) => !claimed.has(index) && aliases.includes(value),
    )
    if (position >= 0) {
      mapping[field] = position
      claimed.add(position)
    }
  }

  for (const field of fields) {
    if (mapping[field] !== undefined) continue
    const aliases = HEADER_ALIASES[field]
    const position = normalized.findIndex(
      (value, index) =>
        !claimed.has(index) && aliases.some((alias) => value.startsWith(alias)),
    )
    if (position >= 0) {
      mapping[field] = position
      claimed.add(position)
    }
  }

  return mapping
}

// Parses a decimal amount in either German (`1.234,56`) or English (`1234.56`)
// notation and returns it as a two-decimal string, or `null` when invalid.
export function parseAmount(raw: string): string | null {
  let value = raw.replace(/[^0-9.,+-]/g, '')
  if (value === '' || value === '-' || value === '+' || value === '.' || value === ',') {
    return null
  }
  const lastComma = value.lastIndexOf(',')
  const lastDot = value.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      value = value.replace(/\./g, '').replace(',', '.')
    } else {
      value = value.replace(/,/g, '')
    }
  } else if (lastComma >= 0) {
    value = value.replace(',', '.')
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed.toFixed(2) : null
}

function pad2(value: string): string {
  return value.length === 1 ? `0${value}` : value
}

function isValidIsoDate(iso: string): boolean {
  const parsed = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso
}

// A trailing time component is accepted and dropped: several banks date a
// booking with a full timestamp (`2026-01-06 23:26:24`) and the import only
// needs the calendar day behind it.
const TIME_SUFFIX = String.raw`(?:[ T]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?`
const ISO_DATE = new RegExp(String.raw`^(\d{4})-(\d{2})-(\d{2})${TIME_SUFFIX}$`)
const EURO_DATE = new RegExp(String.raw`^(\d{1,2})[./](\d{1,2})[./](\d{4})${TIME_SUFFIX}$`)
const EURO_DATE_SHORT = new RegExp(String.raw`^(\d{1,2})[./](\d{1,2})[./](\d{2})${TIME_SUFFIX}$`)

// Parses ISO (`YYYY-MM-DD`) and European (`DD.MM.YYYY`, `DD/MM/YYYY`,
// `DD.MM.YY`) dates into an ISO date string, or `null` when invalid. An
// optional time after the date is tolerated and ignored.
export function parseDate(raw: string): string | null {
  const value = raw.trim()
  let match = ISO_DATE.exec(value)
  if (match) {
    const iso = `${match[1]}-${match[2]}-${match[3]}`
    return isValidIsoDate(iso) ? iso : null
  }
  match = EURO_DATE.exec(value)
  if (match) {
    const iso = `${match[3]}-${pad2(match[2] ?? '')}-${pad2(match[1] ?? '')}`
    return isValidIsoDate(iso) ? iso : null
  }
  match = EURO_DATE_SHORT.exec(value)
  if (match) {
    const iso = `20${match[3]}-${pad2(match[2] ?? '')}-${pad2(match[1] ?? '')}`
    return isValidIsoDate(iso) ? iso : null
  }
  return null
}

function optionalField(row: string[], position: number | undefined): string | null {
  if (position === undefined) return null
  const value = row[position]?.trim() ?? ''
  return value === '' ? null : value
}

// Parses CSV content into importable transaction rows plus per-line errors.
// The first non-empty line is treated as the header row.
export function parseTransactionCsv(content: string): ParsedImport {
  return parseTransactionRows(parseCsvRows(content, detectDelimiter(content)))
}

// Maps a table (first row = header, remaining rows = bookings) to importable
// rows plus per-row errors. Shared by the CSV and the spreadsheet importer, so
// both accept the identical set of column headers and value formats.
export function parseTransactionRows(rows: string[][]): ParsedImport {
  const errors: ImportParseError[] = []
  const parsed: ParsedImportRow[] = []

  if (rows.length === 0) {
    return { rows: parsed, errors: [{ line: 0, message: 'The file is empty.' }] }
  }

  const headerRow = rows[0] ?? []
  const mapping = mapHeader(headerRow)
  if (mapping.bookedAt === undefined || mapping.amount === undefined) {
    return {
      rows: parsed,
      errors: [
        {
          line: 1,
          message: 'The header must contain a date column and an amount column.',
        },
      ],
    }
  }

  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index] ?? []
    const line = index + 1
    const bookedAt = parseDate(row[mapping.bookedAt] ?? '')
    if (!bookedAt) {
      errors.push({ line, message: 'The date is missing or has an unsupported format.' })
      continue
    }
    const amount = parseAmount(row[mapping.amount] ?? '')
    if (amount === null) {
      errors.push({ line, message: 'The amount is missing or is not a valid number.' })
      continue
    }
    parsed.push({
      line,
      bookedAt,
      amount,
      description: optionalField(row, mapping.description),
      counterparty: optionalField(row, mapping.counterparty),
      category: optionalField(row, mapping.category),
    })
  }

  return { rows: parsed, errors }
}
