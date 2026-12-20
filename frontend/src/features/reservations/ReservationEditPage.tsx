// Implements: F-06
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Banner, RetryBanner, Spinner } from '../../components/Feedback'
import { buildDayChips, partyLabel } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { generateTimeSlots } from '../../lib/slots'
import { useServices } from '../../app/useServices'
import type { AvailableTable, Reservation, Restaurant } from '../../services/types'

export function ReservationEditPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { reservations, restaurant, availability } = useServices()
  const days = useMemo(() => buildDayChips(), [])
  const [item, setItem] = useState<Reservation | null>(null)
  const [profile, setProfile] = useState<Restaurant | null>(null)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [guests, setGuests] = useState(2)
  const [tableId, setTableId] = useState('')
  const [tables, setTables] = useState<AvailableTable[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const load = useCallback(async () => {
    try {
      const [reservation, nextProfile] = await Promise.all([
        reservations.getById(id),
        restaurant.getRestaurant(),
      ])
      setItem(reservation)
      setProfile(nextProfile)
      setDate(reservation.date)
      setTime(reservation.timeSlot)
      setGuests(reservation.guests)
      setTableId(reservation.tableId)
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }, [id, reservations, restaurant])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!date || !time) {
      return
    }
    availability
      .getAvailability({ date, time, guests })
      .then((result) => {
        const next = [...result.availableTables]
        if (item && item.date === date && item.timeSlot === time && item.guests === guests) {
          if (!next.some((table) => table.tableId === item.tableId)) {
            next.unshift({
              tableId: item.tableId,
              tableNumber: Number(item.tableId),
              minSeats: 1,
              maxSeats: 8,
            })
          }
        }
        setTables(next)
      })
      .catch((caught) => setError(errorMessage(caught)))
  }, [availability, date, guests, item, time])

  async function save() {
    setPending(true)
    setError(null)
    try {
      await reservations.update(id, { date, timeSlot: time, guests, tableId })
      navigate(`/reservations/${id}`)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  if (error && !item) {
    return (
      <main className="page">
        <RetryBanner message={error} onRetry={() => void load()} />
      </main>
    )
  }

  if (!item || !profile) {
    return (
      <main className="page">
        <Spinner />
      </main>
    )
  }

  const slots = generateTimeSlots(profile)

  return (
    <main className="page">
      <h1 className="page-title">שינוי הזמנה</h1>
      {error ? <Banner>{error}</Banner> : null}
      <div className="spread">
        <span>סועדים</span>
        <div className="stepper">
          <button type="button" aria-label="פחות סועדים" onClick={() => setGuests((value) => Math.max(1, value - 1))}>
            −
          </button>
          <strong>{guests}</strong>
          <button type="button" aria-label="יותר סועדים" onClick={() => setGuests((value) => Math.min(8, value + 1))}>
            +
          </button>
        </div>
      </div>
      <div className="scroller">
        {days.map((day) => (
          <button
            key={day.iso}
            type="button"
            className="date-chip"
            aria-pressed={day.iso === date}
            onClick={() => setDate(day.iso)}
          >
            <span>{day.short}</span>
            <strong>{day.num}</strong>
          </button>
        ))}
      </div>
      <div className="scroller">
        {slots.map((slot) => (
          <button
            key={slot}
            type="button"
            className="slot"
            aria-pressed={time === slot}
            onClick={() => setTime(slot)}
          >
            <span className="ltr">{slot}</span>
          </button>
        ))}
      </div>
      <div className="stack">
        {tables.map((table) => (
          <button
            key={table.tableId}
            type="button"
            className="card spread"
            onClick={() => setTableId(table.tableId)}
          >
            <strong>שולחן {table.tableNumber}</strong>
            <span>{tableId === table.tableId ? 'נבחר' : 'בחירה'}</span>
          </button>
        ))}
      </div>
      <p className="muted">{partyLabel(guests)}</p>
      <Button block disabled={pending || !tableId} onClick={() => void save()}>
        {pending ? 'מעדכנים...' : 'עדכון הזמנה'}
      </Button>
    </main>
  )
}
