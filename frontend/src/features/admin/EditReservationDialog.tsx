// Implements: F-10 (manager edits a booking, including its table)
import { useState, type FormEvent } from 'react'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Banner } from '../../components/Feedback'
import { SelectField, TextField } from '../../components/TextField'
import { parseIsoDate, slotMinutes } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { generateTimeSlots } from '../../lib/slots'
import { useResource } from '../../lib/useResource'
import { isValidDate, isValidPhone } from '../../lib/validation'
import type { Reservation, Restaurant, RestaurantTable } from '../../services/types'
import pages from '../../styles/pages.module.css'

export function EditReservationDialog({
  item,
  profile,
  tables,
  onClose,
  onSaved,
}: {
  item: Reservation
  profile: Restaurant
  tables: RestaurantTable[]
  onClose: () => void
  onSaved: () => void
}) {
  const { admin, availability } = useServices()
  const [draft, setDraft] = useState(item)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const slots = generateTimeSlots(profile)
  const validDate = isValidDate(draft.date)
  const sameSlot = draft.date === item.date && draft.timeSlot === item.timeSlot
  const arrived = item.status === 'CHECKED_IN'

  const free = useResource(
    async () => {
      if (!validDate) return []
      // Availability refuses past times. For a booking that already started, the save checks the table instead.
      const start = parseIsoDate(draft.date)
      start.setMinutes(slotMinutes(draft.timeSlot))
      if (sameSlot && start.getTime() <= Date.now()) return tables.map((table) => table.tableId)
      const result = await availability.getAvailability({
        date: draft.date,
        time: draft.timeSlot,
        guests: draft.guests,
        excludeReservationId: item.reservationId,
      })
      return result.availableTables.map((table) => table.tableId)
    },
    `${draft.date}|${draft.timeSlot}|${draft.guests}`,
  )

  const options = tables.filter(
    (table) =>
      table.isActive &&
      table.minSeats <= draft.guests &&
      draft.guests <= table.maxSeats &&
      (free.data?.includes(table.tableId) || (sameSlot && table.tableId === item.tableId)),
  )
  const tableValid = free.fresh && options.some((table) => table.tableId === draft.tableId)
  const valid = validDate && tableValid && draft.customerName.trim() !== '' && isValidPhone(draft.phone)

  const change = (patch: Partial<Reservation>) => setDraft((value) => ({ ...value, ...patch }))

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    setPending(true)
    try {
      const { date, timeSlot, guests, tableId, phone } = draft
      await admin.patchReservation(item.reservationId, {
        action: 'UPDATE',
        date,
        timeSlot,
        guests,
        tableId,
        phone,
        customerName: draft.customerName.trim(),
      })
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught))
      setPending(false)
    }
  }

  return (
    <Dialog title="עריכת הזמנה" onClose={onClose}>
      <form className={pages.form} onSubmit={onSubmit} noValidate>
        {error ? <Banner>{error}</Banner> : null}
        <TextField label="שם" value={draft.customerName} onChange={(e) => change({ customerName: e.target.value })} />
        <TextField label="טלפון" type="tel" dir="ltr" value={draft.phone} onChange={(e) => change({ phone: e.target.value })} />
        <div className={pages.pair}>
          <TextField label="תאריך" type="date" value={draft.date} disabled={arrived} onChange={(e) => change({ date: e.target.value })} />
          <SelectField label="שעה" value={draft.timeSlot} disabled={arrived} onChange={(e) => change({ timeSlot: e.target.value })}>
            {(slots.includes(item.timeSlot) ? slots : [item.timeSlot, ...slots]).map((slot) => (
              <option key={slot}>{slot}</option>
            ))}
          </SelectField>
          <SelectField label="סועדים" value={draft.guests} onChange={(e) => change({ guests: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, index) => index + 1).map((count) => (
              <option key={count}>{count}</option>
            ))}
          </SelectField>
          <SelectField label="שולחן" value={tableValid ? draft.tableId : ''} onChange={(e) => change({ tableId: e.target.value })}>
            <option value="" disabled>
              {free.fresh && options.length === 0 ? 'אין שולחן פנוי' : 'בחרו שולחן'}
            </option>
            {options.map((table) => (
              <option key={table.tableId} value={table.tableId}>
                {table.tableNumber} · {table.maxSeats} מק׳
              </option>
            ))}
          </SelectField>
        </div>
        <div className={pages.equal}>
          <Button variant="secondary" onClick={onClose}>
            סגירה
          </Button>
          <Button type="submit" disabled={pending || !valid}>
            שמירה
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
