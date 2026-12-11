// File type detection for the import.
//
// The user does not declare a format: it is read from the file's signature so
// that dropping a file is enough. A CSV file has no magic number, so it is the
// fallback for everything that is neither a PDF nor a ZIP container.

export type ImportFormat = 'csv' | 'pdf' | 'xlsx'

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46] // "%PDF"
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04] // "PK\u0003\u0004"

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false
  return signature.every((byte, index) => bytes[index] === byte)
}

// Identifies the format from the leading bytes of the file. An XLSX file is a
// ZIP container, so it is recognised by the ZIP signature.
export function detectImportFormat(bytes: Uint8Array): ImportFormat {
  if (startsWith(bytes, PDF_SIGNATURE)) return 'pdf'
  if (startsWith(bytes, ZIP_SIGNATURE)) return 'xlsx'
  return 'csv'
}
