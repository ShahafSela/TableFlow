// Implements: F-02, F-06 (change date, time or party size; table stays automatic)
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useServices } from '../../app/useServices'
import { Button, ButtonLink } from '../../components/Button'
import { Banner, EmptyState, Loading, RetryBanner } from '../../components/Feedback'
import { restaurantCopy } from '../../content/restaurant'
import { withSmallestTable } from '../../lib/assignTable'
import { errorMessage } from '../../lib/errors'
import { generateTimeSlots } from '../../lib/slots'
import { useResource } from '../../lib/useResource'
import type { Reservation, Restaurant } from '../../services/types'
import pages from '../../styles/pages.module.css'
import { ClosingNote } from '../booking/ClosingNote'
import { DayStrip, GuestStepper, SlotGrid, type SlotState } from '../booking/pickers'
import { slotStarted } from '../booking/slotRules'
import { useDayAvailability } from '../booking/useDayAvailability'
import { isOpen } from './isOpen'

export function ReservationEditPage() {
  const { id = '' } = useParams()
  const { reservations, restaurant } = useServices()
  const resource = useResource(
    async () => {
      const item = await reservations.getById(id)
      const profile = await restaurant.getRestaurant(item.restaurantId)
      return { item, profile }
    },
    id,
  )

  if (resource.error || !resource.fresh || !resource.data) {
    return (
      <main className={pages.narrow}>
        {resource.error ? <RetryBanner message={resource.error} onRetry={resource.reload} /> : <Loading />}
        <ButtonLink to="/reservations" block variant="secondary">
          חזרה להזמנות
        </ButtonLink>
      </main>
    )
  }

  const { item, profile } = resource.data
  if (!isOpen(item)) {
    return (
      <main className={pages.narrow}>
        <EmptyState
          title="אי אפשר לשנות את ההזמנה"
          body="היא בוטלה או שהמועד כבר התחיל."
          action={<ButtonLink to="/reservations">חזרה להזמנות</ButtonLink>}
        />
      </main>
    )
  }
  return <EditForm item={item} profile={profile} />
}

function EditForm({ item, profile }: { item: Reservation; profile: Restaurant }) {
  const { reservations, availability } = useServices()
  const navigate = useNavigate()
  const [now] = useState(() => new Date())
  const [date, setDate] = useState(item.date)
  const [time, setTime] = useState<string | null>(item.timeSlot)
  const [guests, setGuests] = useState(item.guests)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const slots = useMemo(() => generateTimeSlots(profile), [profile])
  const day = useDayAvailability(date, guests, slots, item.reservationId, item.restaurantId)

  function stateOf(slot: string): SlotState {
    if (slotStarted(date, slot, now)) return 'past'
    return day.open[slot] ? 'open' : 'full'
  }

  const unchanged = date === item.date && time === item.timeSlot && guests === item.guests
  const canSave = !unchanged && time !== null && day.ready && stateOf(time) === 'open'

  async function save() {
    if (!time) return
    setPending(true)
    setError(null)
    try {
      const query = {
        date,
        time,
        guests,
        excludeReservationId: item.reservationId,
        restaurantId: item.restaurantId,
      }
      await withSmallestTable(availability, query, (tableId) =>
        reservations.update(item.reservationId, { date, timeSlot: time, guests, tableId }),
      )
      navigate(`/reservations/${item.reservationId}`, { replace: true })
    } catch (caught) {
      setError(errorMessage(caught))
      setPending(false)
      day.reload()
    }
  }

  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>שינוי הזמנה</h1>
      {error ? <Banner>{error}</Banner> : null}
      <GuestStepper
        value={guests}
        max={restaurantCopy.maxOnlineGuests}
        onChange={(next) => {
          setGuests(next)
          setTime(null)
        }}
      />
      <DayStrip
        value={date}
        onChange={(next) => {
          setDate(next)
          setTime(null)
        }}
      />
      <div className={pages.stack}>
        <SlotGrid date={date} slots={slots} value={time} stateOf={stateOf} ready={day.ready} onChange={setTime} />
        <ClosingNote time={time} profile={profile} />
        {day.error ? <RetryBanner message={day.error} onRetry={day.reload} /> : null}
      </div>
      <Button block disabled={pending || !canSave} onClick={() => void save()}>
        {pending ? 'מעדכנים…' : 'שמירת השינוי'}
      </Button>
      <ButtonLink to={`/reservations/${item.reservationId}`} block variant="secondary">
        ביטול
      </ButtonLink>
    </main>
  )
}
