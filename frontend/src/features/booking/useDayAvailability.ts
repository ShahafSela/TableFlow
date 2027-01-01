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
      // One request for the whole day: one per slot would exceed the API's concurrency limit.
      const upcoming = slots.some((slot) => !slotStarted(date, slot, new Date()))
      const times = upcoming ? await availability.getOpenTimes({ date, guests, excludeReservationId, restaurantId }) : []
      const open: Record<string, boolean> = Object.fromEntries(slots.map((slot) => [slot, times.includes(slot)]))
      return { key: `${date}|${guests}`, open }
    },
    `${date}|${guests}|${slots.join(',')}`,
  )
  const ready = day.fresh && day.data?.key === `${date}|${guests}` && slots.length > 0
  return { ready, open: day.data?.open ?? {}, error: day.error, loading: day.loading, reload: day.reload }
}
