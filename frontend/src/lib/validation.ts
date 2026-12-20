const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^[0-9+\-\s]{9,15}$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^\d{2}:\d{2}$/

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

export function isValidPhone(value: string): boolean {
  return PHONE_PATTERN.test(value.trim())
}

export function isValidDate(value: string): boolean {
  return DATE_PATTERN.test(value)
}

export function isValidTime(value: string): boolean {
  return TIME_PATTERN.test(value)
}

export function isValidGuestCount(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 8
}

export function passwordIssues(password: string): string[] {
  const issues: string[] = []
  if (password.length < 8) issues.push('לפחות 8 תווים')
  if (!/[A-Z]/.test(password)) issues.push('אות גדולה באנגלית')
  if (!/[a-z]/.test(password)) issues.push('אות קטנה באנגלית')
  if (!/[0-9]/.test(password)) issues.push('ספרה')
  return issues
}

export function isPastDate(iso: string): boolean {
  return iso < new Date().toISOString().slice(0, 10)
}
