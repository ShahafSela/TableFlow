// Implements: F-06, F-08, F-10 (mock-only demo bookings so screens show realistic load)
import { addDays, parseIsoDate, startOfWeek, todayIso } from '../lib/dates'
import { generateTimeSlots } from '../lib/slots'
import type { Reservation, Restaurant, RestaurantTable } from '../services/types'

const GUESTS = [
  'נועה לוי',
  'דניאל כהן',
  'מיכל אברהם',
  'יוסי מזרחי',
  'שירה פרץ',
  'אורי ביטון',
  'תמר גולן',
  'עידו שפירא',
  'הילה נחום',
  'אביב סער',
  'ליה דהן',
  'עמית רז',
  'נטע שלו',
  'אסף קורן',
  'מאיה פרידמן',
  'בן חדד',
  'רותם ויס',
  'גל ברק',
  'רון אלון',
  'יעל אשכנזי',
]

/** Share of tables booked per weekday (Sun..Sat) — Thu/Fri busiest. */
const WEEKDAY_LOAD = [0.45, 0.35, 0.4, 0.5, 0.75, 0.85, 0.6]
/** Relative demand per slot index (lunch moderate, afternoon quiet, dinner peak). */
const SLOT_DEMAND = [0.7, 0.45, 0.2, 0.55, 1, 1, 0.75]

function seededRandom(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

function slotHasStarted(date: string, slot: string, now: Date): boolean {
  const [hours, minutes] = slot.split(':').map(Number)
  const start = parseIsoDate(date)
  start.setHours(hours, minutes, 0, 0)
  return start.getTime() <= now.getTime()
}

export function buildDemoReservations(
  restaurant: Restaurant,
  tables: RestaurantTable[],
  restaurantId = 'MAIN',
  now = new Date(),
): Reservation[] {
  const today = todayIso()
  const first = startOfWeek(today)
  const slots = generateTimeSlots(restaurant, restaurant.slotDurationMinutes)
  const active = tables.filter((table) => table.isActive)
  const reservations: Reservation[] = []
  let serial = 1

  for (let offset = 0; offset < 14; offset += 1) {
    const date = addDays(first, offset)
    const random = seededRandom(`${restaurantId}|${date}`)
    const load = WEEKDAY_LOAD[parseIsoDate(date).getDay()]

    slots.forEach((slot, slotIndex) => {
      const demand = load * (SLOT_DEMAND[slotIndex] ?? 0.5)
      active.forEach((table) => {
        if (random() > demand) {
          return
        }
        const span = table.maxSeats - Math.max(1, table.minSeats) + 1
        const guests = Math.max(1, table.minSeats) + Math.floor(random() * span)
        const name = GUESTS[Math.floor(random() * GUESTS.length)]
        const started = slotHasStarted(date, slot, now)
        const roll = random()
        const status: Reservation['status'] = roll < 0.06
          ? 'CANCELLED'
          : started && roll < 0.93
            ? 'CHECKED_IN'
            : 'CONFIRMED'
        const id = `demo${String(serial).padStart(4, '0')}`
        serial += 1
        reservations.push({
          reservationId: id,
          restaurantId,
          userId: `demo-guest-${Math.floor(random() * 400)}`,
          customerName: name,
          customerEmail: '',
          phone: `05${Math.floor(random() * 10)}-${String(Math.floor(random() * 9000000) + 1000000)}`,
          date,
          timeSlot: slot,
          guests,
          tableId: table.tableId,
          status,
          createdAt: new Date(now.getTime() - (offset + 3) * 86400000).toISOString(),
        })
      })
    })
  }

  return reservations
}
