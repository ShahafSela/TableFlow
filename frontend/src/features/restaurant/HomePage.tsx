// Implements: F-01, F-02
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button'
import { EmptyState, RetryBanner, Spinner } from '../../components/Feedback'
import { buildDayChips, formatLongDate, partyLabel } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { nearbySlots } from '../../lib/nearbySlots'
import { generateTimeSlots } from '../../lib/slots'
import { useServices } from '../../app/useServices'
import type { AvailableTable, Restaurant } from '../../services/types'

export function HomePage() {
  const { restaurant, availability } = useServices()
  const navigate = useNavigate()
  const days = useMemo(() => buildDayChips(), [])
  const [profile, setProfile] = useState<Restaurant | null>(null)
  const [guests, setGuests] = useState(2)
  const [date, setDate] = useState(days[0]?.iso ?? '')
  const [time, setTime] = useState<string | null>(null)
  const [tableId, setTableId] = useState<string | null>(null)
  const [slotState, setSlotState] = useState<Record<string, AvailableTable[]>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const nextProfile = await restaurant.getRestaurant()
      setProfile(nextProfile)
      const slots = generateTimeSlots(nextProfile)
      const results = await Promise.all(
        slots.map(async (slot) => {
          const result = await availability.getAvailability({ date, time: slot, guests })
          return [slot, result.availableTables] as const
        }),
      )
      setSlotState(Object.fromEntries(results))
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }, [availability, date, guests, restaurant])

  useEffect(() => {
    void load()
  }, [load])

  const slots = profile ? generateTimeSlots(profile) : []
  const tables = time ? (slotState[time] ?? []) : []
  const alternatives =
    time && tables.length === 0
      ? nearbySlots(slots, time).filter((slot) => (slotState[slot] ?? []).length > 0)
      : []

  function continueBooking() {
    if (!date || !time || !tableId) {
      return
    }
    navigate(`/book?date=${date}&time=${time}&guests=${guests}&tableId=${tableId}`)
  }

  return (
    <main className="page">
      {loading && !profile ? <Spinner /> : null}
      {error ? <RetryBanner message={error} onRetry={() => void load()} /> : null}
      {profile ? (
        <>
          <div className="hero-art" aria-hidden="true" />
          <div>
            <h1 className="page-title">{profile.name}</h1>
            <p className="muted">
              פתוח היום{' '}
              <span className="ltr">
                {profile.openHour}–{profile.closeHour}
              </span>
              {' · '}
              ישיבה של {profile.slotDurationMinutes} דקות
            </p>
          </div>

          <section className="stack">
            <div className="spread">
              <div>
                <h2 className="section-title">הזמנת שולחן</h2>
                <p className="muted">עד 8 סועדים בהזמנה אונליין</p>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  aria-label="פחות סועדים"
                  onClick={() => {
                    setGuests((value) => Math.max(1, value - 1))
                    setTime(null)
                    setTableId(null)
                  }}
                >
                  −
                </button>
                <strong>{guests}</strong>
                <button
                  type="button"
                  aria-label="יותר סועדים"
                  onClick={() => {
                    setGuests((value) => Math.min(8, value + 1))
                    setTime(null)
                    setTableId(null)
                  }}
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <h2 className="section-title">תאריך</h2>
              <div className="scroller">
                {days.map((day) => (
                  <button
                    key={day.iso}
                    type="button"
                    className="date-chip"
                    aria-pressed={day.iso === date}
                    onClick={() => {
                      setDate(day.iso)
                      setTime(null)
                      setTableId(null)
                    }}
                  >
                    <span>{day.short}</span>
                    <strong>{day.num}</strong>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="spread">
                <h2 className="section-title">שעה</h2>
                <span className="muted">{formatLongDate(date)}</span>
              </div>
              <div className="scroller">
                {slots.map((slot) => {
                  const open = (slotState[slot] ?? []).length > 0
                  return (
                    <button
                      key={slot}
                      type="button"
                      className={open ? 'slot' : 'slot full'}
                      aria-pressed={time === slot}
                      aria-label={open ? slot : `${slot} תפוס`}
                      onClick={() => {
                        setTime(slot)
                        setTableId(null)
                      }}
                    >
                      <span className="ltr">{slot}</span>
                    </button>
                  )
                })}
              </div>
              <p className="muted">שעות מחוקות תפוסות. בחרו שעה תפוסה כדי לראות חלופות קרובות.</p>
            </div>

            {time && tables.length === 0 ? (
              <EmptyState
                title={`אין שולחנות פנויים ב־${time}`}
                action={
                  alternatives.length > 0 ? (
                    <div className="scroller">
                      {alternatives.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          className="chip"
                          onClick={() => {
                            setTime(slot)
                            setTableId(null)
                          }}
                        >
                          <span className="ltr">{slot}</span>
                        </button>
                      ))}
                    </div>
                  ) : null
                }
              />
            ) : null}

            {tables.length > 0 ? (
              <div className="stack">
                <h2 className="section-title">בחרו שולחן</h2>
                {tables.map((table) => (
                  <button
                    key={table.tableId}
                    type="button"
                    className="card spread"
                    aria-pressed={tableId === table.tableId}
                    onClick={() => setTableId(table.tableId)}
                    style={{
                      borderColor: tableId === table.tableId ? 'var(--accent)' : undefined,
                    }}
                  >
                    <strong>שולחן {table.tableNumber}</strong>
                    <span className="muted">
                      {table.minSeats}–{table.maxSeats} מקומות
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <div className="sticky-cta">
            <Button block disabled={!time || !tableId} onClick={continueBooking}>
              {time && tableId
                ? `המשך · ${formatLongDate(date)} · ${time} · ${partyLabel(guests)}`
                : time
                  ? 'בחרו שולחן'
                  : 'בחרו שעה'}
            </Button>
          </div>
        </>
      ) : null}
    </main>
  )
}
