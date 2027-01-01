export type SlotConfig = {
  openHour: string
  closeHour: string
  slotDurationMinutes: number
}

function parseMinutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) {
    throw new Error(`Invalid time value: ${value}`)
  }

  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours * 60 + minutes
}

function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/** Customers can start on any quarter hour; the API locks tables in blocks of the same size. */
export const BOOKING_STEP_MINUTES = 15

/** The API refuses later starts: LAST_BOOKING_MINUTES in backend/reservation_utils.py. */
export const LAST_BOOKING_MINUTES = 30

/** Start times on quarter hours, up to half an hour before closing. */
export function generateTimeSlots(config: SlotConfig, step = BOOKING_STEP_MINUTES): string[] {
  const open = Math.ceil(parseMinutes(config.openHour) / BOOKING_STEP_MINUTES) * BOOKING_STEP_MINUTES
  const close = parseMinutes(config.closeHour)
  const duration = config.slotDurationMinutes

  if (duration <= 0 || step <= 0) {
    return []
  }

  const slots: string[] = []
  for (let start = open; start + LAST_BOOKING_MINUTES <= close; start += step) {
    slots.push(formatMinutes(start))
  }
  return slots
}

export function isValidBookingSlot(time: string, config: SlotConfig): boolean {
  return generateTimeSlots(config).includes(time)
}

/** True when closing time cuts the seating short. */
export function endsAtClosing(time: string, config: SlotConfig): boolean {
  return parseMinutes(time) + config.slotDurationMinutes > parseMinutes(config.closeHour)
}
