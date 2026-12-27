// Implements: F-06 (which reservations can still be changed)
import { slotStarted } from '../booking/slotRules'
import type { Reservation } from '../../services/types'

/** Confirmed and not yet started. */
export function isOpen(item: Reservation, now = new Date()): boolean {
  return item.status === 'CONFIRMED' && !slotStarted(item.date, item.timeSlot, now)
}
