// Spreadsheet parsing for transaction import.
//
// The first worksheet is read as a table and handed to the same row mapper the
// CSV importer uses, so an XLSX export accepts the identical set of column
// headers and value formats. A cell is reduced to text here — the mapper only
// ever sees strings — so dates, numbers, formulas and rich text all arrive in a
// form `parseDate` and `parseAmount` already understand.
import ExcelJS from 'exceljs'
import { parseTransactionRows, type ParsedImport } from './csv.js'

// A date cell comes out of exceljs as a `Date` whose UTC fields are the ones
// shown in the spreadsheet, so the UTC getters are used to read it back. Local
// getters would shift the day on a server west of UTC.
function formatDateCell(value: Date): string {
  const year = String(value.getUTCFullYear()).padStart(4, '0')
  const month = String(value.getUTCMonth() + 1).padStart(2, '0')
  const day = String(value.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function cellToText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return formatDateCell(value)
  if (typeof value === 'object') {
    // Rich text before the hyperlink shape: both carry a `text` property.
    if ('richText' in value) {
      const parts = (value as { richText: { text: string }[] }).richText
      return parts.map((part) => part.text).join('')
    }
    if ('text' in value) {
      const text = (value as { text: unknown }).text
      return typeof text === 'string' ? text : ''
    }
    // A formula cell carries its computed result, which is what the sheet shows.
    if ('result' in value) return cellToText((value as { result: unknown }).result)
    return ''
  }
  return String(value)
}

// exceljs declares its own `Buffer` as an `ArrayBuffer`, so the bytes are
// handed over as a plain, exactly-sized buffer instead of a view into one.
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return copy
}

// Reads the first worksheet of an XLSX file into importable transaction rows.
export async function parseTransactionXlsx(bytes: Uint8Array): Promise<ParsedImport> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(toArrayBuffer(bytes))

  const sheet = workbook.worksheets[0]
  if (sheet === undefined) {
    return { rows: [], errors: [{ line: 0, message: 'The workbook has no worksheet.' }] }
  }

  const table: string[][] = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    // `values` is 1-based and starts with an unused slot at index 0. exceljs
    // also types it as an object for the setter form, which a loaded file never
    // produces.
    const values = row.values
    const cells = Array.isArray(values) ? values.slice(1) : []
    table.push(cells.map(cellToText))
  })

  return parseTransactionRows(table.filter((row) => row.some((cell) => cell.trim() !== '')))
}
