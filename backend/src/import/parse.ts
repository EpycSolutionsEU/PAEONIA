// Turns an uploaded import file into importable transaction rows.
//
// The format is read from the file's signature, so the user never has to
// declare it: a PDF, a spreadsheet (XLSX is a ZIP container) or CSV text. Only
// the reading differs — all three paths end in the same booking-row model, so
// the preview, the duplicate check and the stored transactions are identical
// regardless of what was dropped.
import { parseTransactionCsv, type ImportParseError, type ParsedImportRow } from './csv.js'
import { detectImportFormat, type ImportFormat } from './detect.js'
import { parseTransactionPdf } from './pdf.js'
import { decodeBytes } from './text.js'
import { parseTransactionXlsx } from './xlsx.js'

export interface ParsedDocument {
  format: ImportFormat
  rows: ParsedImportRow[]
  errors: ImportParseError[]
}

export async function parseImportDocument(bytes: Uint8Array): Promise<ParsedDocument> {
  const format = detectImportFormat(bytes)

  if (format === 'pdf') {
    const parsed = await parseTransactionPdf(bytes)
    return { format, rows: parsed.rows, errors: parsed.errors }
  }
  if (format === 'xlsx') {
    const parsed = await parseTransactionXlsx(bytes)
    return { format, rows: parsed.rows, errors: parsed.errors }
  }

  const parsed = parseTransactionCsv(decodeBytes(bytes))
  return { format, rows: parsed.rows, errors: parsed.errors }
}
