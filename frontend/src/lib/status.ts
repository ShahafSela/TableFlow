import type { ReservationStatus } from '../services/types'

export function statusLabel(status: ReservationStatus): string {
  switch (status) {
    case 'CONFIRMED':
      return 'מאושר'
    case 'CHECKED_IN':
      return 'הגיע'
    case 'CANCELLED':
      return 'בוטל'
    case 'NO_SHOW':
      return 'לא הגיע'
    default: {
      const exhaustive: never = status
      return exhaustive
    }
  }
}
