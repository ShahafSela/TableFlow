import { slotMinutes } from './dates'

/** The slots closest to `selected`, in time order. */
export function nearbySlots(slots: string[], selected: string, count = 4): string[] {
  const distance = (slot: string) => Math.abs(slotMinutes(slot) - slotMinutes(selected))
  return slots
    .filter((slot) => slot !== selected)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, count)
    .sort()
}
