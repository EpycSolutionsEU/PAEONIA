// PDF statement parsing for transaction import.
//
// The text of every page is extracted and then read line by line. A line counts
// as a booking when it starts with a date; the first amount on that line is
// taken as the booked amount and the remaining text as the description.
//
// This is deliberately a heuristic: bank statements share no machine-readable
// layout, so the parser states its rule instead of pretending to understand
// every bank. Lines that start with a date but carry no recognisable amount are
// reported as errors rather than guessed at, and the caller shows the result
// before anything is stored.
import { extractText, getDocumentProxy } from 'unpdf'
import {
  parseAmount,
  parseDate,
  type ImportParseError,
  type ParsedImport,
  type ParsedImportRow,
} from './csv.js'

// A date at the very start of a line, followed by a boundary so that a longer
// token is not cut in half.
const LEADING_DATE = /^(?:\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})(?=\s|$)/

// An amount with cents, in German (`1.234,56`) or English (`1,234.56`) notation.
// A currency symbol, leading sign or trailing sign is tolerated. Cents are
// required: a bare integer is far more likely to be a reference number than an
// amount, and guessing there would book wrong data.
const AMOUNT =
  /[-+]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}[-+]?|[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}[-+]?/

// A line whose leading text names a balance is a running total, not a booking.
const BALANCE_MARKERS = [
  'alter kontostand',
  'neuer kontostand',
  'kontostand',
  'uebertrag',
  'übertrag',
  'saldo',
  'previous balance',
  'closing balance',
  'opening balance',
  'new balance',
  'carry forward',
  'balance',
]

// Reads the leading date tokens off a line. Statements frequently carry both a
// booking and a value date; the first one is used as the booking date.
function readLeadingDate(line: string): { bookedAt: string; rest: string } | null {
  let rest = line
  let bookedAt: string | null = null
  for (;;) {
    const match = LEADING_DATE.exec(rest)
    if (match === null) break
    const parsed = parseDate(match[0])
    if (parsed === null) break
    bookedAt = bookedAt ?? parsed
    rest = rest.slice(match[0].length).trimStart()
  }
  return bookedAt === null ? null : { bookedAt, rest }
}

function isBalanceLine(rest: string): boolean {
  const head = rest.slice(0, 40).toLowerCase()
  return BALANCE_MARKERS.some((marker) => head.includes(marker))
}

// Statements mark an outgoing amount either with a leading or a trailing minus.
// Both are normalised to a leading minus so `parseAmount` understands them.
function normalizeSign(token: string): string {
  if (token.endsWith('-')) return `-${token.slice(0, -1)}`
  if (token.endsWith('+')) return token.slice(0, -1)
  return token
}

function collapse(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

// Reads statement text into importable rows. Exported separately from the PDF
// extraction so the line logic can be tested without a PDF file.
export function parseStatementText(text: string): ParsedImport {
  const rows: ParsedImportRow[] = []
  const errors: ImportParseError[] = []
  const lines = text.split(/\r?\n/)

  for (let index = 0; index < lines.length; index += 1) {
    const line = (lines[index] ?? '').trim()
    if (line === '') continue

    const head = readLeadingDate(line)
    // No leading date: a header, a continuation of the previous purpose text or
    // the surrounding letter. Nothing to book and nothing to report.
    if (head === null) continue
    if (isBalanceLine(head.rest)) continue

    const amountMatch = AMOUNT.exec(head.rest)
    if (amountMatch === null) {
      errors.push({ line: index + 1, message: 'No amount was recognised on this line.' })
      continue
    }
    const amount = parseAmount(normalizeSign(amountMatch[0]))
    if (amount === null) {
      errors.push({ line: index + 1, message: 'The amount is missing or is not a valid number.' })
      continue
    }

    const description = collapse(
      `${head.rest.slice(0, amountMatch.index)} ${head.rest.slice(amountMatch.index + amountMatch[0].length)}`,
    )
    rows.push({
      line: index + 1,
      bookedAt: head.bookedAt,
      amount,
      description: description === '' ? null : description,
      counterparty: null,
      category: null,
    })
  }

  return { rows, errors }
}

// Extracts the text of a PDF and reads the bookings out of it.
export async function parseTransactionPdf(bytes: Uint8Array): Promise<ParsedImport> {
  let text: string
  try {
    const document = await getDocumentProxy(bytes)
    const extracted = await extractText(document, { mergePages: true })
    text = extracted.text
  } catch {
    return {
      rows: [],
      errors: [{ line: 0, message: 'The PDF could not be read. It may be damaged or protected.' }],
    }
  }
  return parseStatementText(text)
}
