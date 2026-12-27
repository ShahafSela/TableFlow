const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const WEEKDAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const MONTHS = [
  'בינואר',
  'בפברואר',
  'במרץ',
  'באפריל',
  'במאי',
  'ביוני',
  'ביולי',
  'באוגוסט',
  'בספטמבר',
  'באוקטובר',
  'בנובמבר',
  'בדצמבר',
]

export function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function todayIso(): string {
  return toIsoDate(new Date())
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

export function formatLongDate(iso: string): string {
  const date = parseIsoDate(iso)
  return `יום ${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`
}

export function formatShortDate(iso: string): string {
  const date = parseIsoDate(iso)
  return `${date.getDate()}.${date.getMonth() + 1}`
}

export function buildDayChips(count = 7) {
  const today = todayIso()
  return Array.from({ length: count }, (_, index) => {
    const iso = addDays(today, index)
    const date = parseIsoDate(iso)
    return {
      iso,
      short: index === 0 ? 'היום' : index === 1 ? 'מחר' : WEEKDAYS_SHORT[date.getDay()],
      num: date.getDate(),
      label: formatLongDate(iso),
    }
  })
}

export function partyLabel(guests: number): string {
  return guests === 1 ? 'סועד אחד' : `${guests} סועדים`
}

export function weekdayShort(iso: string): string {
  return WEEKDAYS_SHORT[parseIsoDate(iso).getDay()]
}

export function startOfWeek(iso: string): string {
  return addDays(iso, -parseIsoDate(iso).getDay())
}

/** Minutes since midnight for an HH:MM slot. */
export function slotMinutes(slot: string): number {
  const [hours, minutes] = slot.split(':').map(Number)
  return hours * 60 + minutes
}
