// Implements: F-02 (availability of every bookable slot on one day)
import { useServices } from '../../app/useServices'
import { useResource } from '../../lib/useResource'
import { slotStarted } from './slotRules'

export function useDayAvailability(
  date: string,
  guests: number,
  slots: string[],
  excludeReservationId?: string,
  restaurantId?: string,
) {
  const { availability } = useServices()
  const day = useResource(
    async () => {
      const entries = await Promise.all(
        slots.map(async (slot) => {
          // The API rejects times that already passed, and one rejection would fail the whole day.
          if (slotStarted(date, slot, new Date())) return [slot, false] as const
          const result = await availability.getAvailability({ date, time: slot, guests, excludeReservationId, restaurantId })
          return [slot, result.availableTables.length > 0] as const
        }),
      )
      return { key: `${date}|${guests}`, open: Object.fromEntries(entries) as Record<string, boolean> }
    },
    `${date}|${guests}|${slots.join(',')}`,
  )
  const ready = day.fresh && day.data?.key === `${date}|${guests}` && slots.length > 0
  return { ready, open: day.data?.open ?? {}, error: day.error, loading: day.loading, reload: day.reload }
}
