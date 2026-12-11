// Formatting helpers for currency amounts and dates.
import i18n from '../i18n'

// Formats a decimal string or number as a currency value.
export function formatAmount(value: string | number, currency = 'EUR'): string {
  const amount = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(amount)) return String(value)
  return new Intl.NumberFormat(i18n.language, { style: 'currency', currency }).format(amount)
}

// Formats a date string as a readable date.
//
// Date-only values ("YYYY-MM-DD") are parsed in local time so the displayed day
// does not shift across time zones.
export function formatDate(value: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const date = dateOnly ? new Date(`${value}T00:00:00`) : new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(date)
}

// Formats a timestamp with its time, for entries where the moment matters —
// several imports can happen on the same day.
export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}
