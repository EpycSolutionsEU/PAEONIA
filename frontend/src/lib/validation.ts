// Shared client-side validation rules for the authentication forms.
//
// These mirror the constraints enforced by the backend so the user gets
// immediate feedback; the server keeps the authoritative checks.

export const MIN_PASSWORD_LENGTH = 8

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Returns true when the value looks like a usable email address.
export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}
