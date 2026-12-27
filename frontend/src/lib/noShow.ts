// Implements: F-11 (no-show table release)
import { parseIsoDate, slotMinutes } from './dates'
import type { Reservation } from '../services/types'

/** The backend refuses a release before this long after the reservation starts. */
export const NO_SHOW_GRACE_MINUTES = 15

export function canReleaseTable(item: Reservation, now: Date): boolean {
  if (item.status !== 'CONFIRMED') return false
  const start = parseIsoDate(item.date)
  start.setMinutes(slotMinutes(item.timeSlot) + NO_SHOW_GRACE_MINUTES)
  return now.getTime() >= start.getTime()
}

export function isLive(item: Reservation): boolean {
  return item.status !== 'CANCELLED' && item.status !== 'NO_SHOW'
}

export function noShowMessage(error: unknown, fallback: string): string {
  const status = (error as { status?: number } | null)?.status
  if (status === 400) return 'אפשר לשחרר שולחן רק 15 דקות אחרי שעת ההזמנה.'
  if (status === 409) return 'סטטוס ההזמנה השתנה. רעננו את הרשימה.'
  return fallback
}
