import type { ReservationStatus } from '../services/types'

export function statusLabel(status: ReservationStatus): string {
  switch (status) {
    case 'CONFIRMED':
      return 'מאושר'
    case 'CHECKED_IN':
      return 'הגיע'
    case 'CANCELLED':
      return 'בוטל'
    default: {
      const exhaustive: never = status
      return exhaustive
    }
  }
}

export function statusClass(status: ReservationStatus): string {
  switch (status) {
    case 'CONFIRMED':
      return 'badge badge-confirmed'
    case 'CHECKED_IN':
      return 'badge badge-checked'
    case 'CANCELLED':
      return 'badge badge-cancelled'
    default: {
      const exhaustive: never = status
      return exhaustive
    }
  }
}
