// Implements: F-02, F-06 (bookable window and past slots)
import { parseIsoDate, slotMinutes } from '../../lib/dates'

export const DAY_COUNT = 14

export function slotStarted(date: string, slot: string, now: Date): boolean {
  const start = parseIsoDate(date)
  start.setMinutes(slotMinutes(slot))
  return start.getTime() <= now.getTime()
}
