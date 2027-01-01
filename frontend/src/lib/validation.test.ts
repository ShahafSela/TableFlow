import { describe, expect, it } from 'vitest'
import { isValidEmail, isValidGuestCount, isValidPhone, passwordIssues } from './validation'
import { nearbySlots } from './nearbySlots'
import { statusLabel } from './status'

describe('validation', () => {
  it('accepts a normal email and phone', () => {
    expect(isValidEmail('dana@example.com')).toBe(true)
    expect(isValidPhone('050-000-0000')).toBe(true)
    expect(isValidGuestCount(4)).toBe(true)
  })

  it('lists Cognito password gaps', () => {
    expect(passwordIssues('short')).toEqual([
      'לפחות 8 תווים',
      'אות גדולה באנגלית',
      'ספרה',
    ])
  })
})

describe('nearbySlots', () => {
  it('returns adjacent slots around the selected time', () => {
    expect(nearbySlots(['12:00', '13:30', '15:00', '16:30'], '13:30', 2)).toEqual([
      '12:00',
      '15:00',
    ])
  })
})

describe('statusLabel', () => {
  it('maps contract statuses to Hebrew labels', () => {
    expect(statusLabel('CONFIRMED')).toBe('מאושר')
    expect(statusLabel('CHECKED_IN')).toBe('הגיע')
    expect(statusLabel('CANCELLED')).toBe('בוטל')
  })
})
