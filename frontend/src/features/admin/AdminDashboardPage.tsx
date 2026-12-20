// Implements: F-08, F-09
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RetryBanner, Spinner } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { addDays, formatLongDate, partyLabel, todayIso } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { useServices } from '../../app/useServices'
import type { Reservation, Restaurant, RestaurantTable } from '../../services/types'

export function AdminDashboardPage() {
  const { admin, restaurant } = useServices()
  const [profile, setProfile] = useState<Restaurant | null>(null)
  const [tables, setTables] = useState<RestaurantTable[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [error, setError] = useState<string | null>(null)
  const today = todayIso()

  const load = useCallback(async () => {
    try {
      const [nextProfile, nextTables, result] = await Promise.all([
        restaurant.getRestaurant(),
        admin.listTables(),
        admin.listReservations({ from: today, to: addDays(today, 6) }),
      ])
      setProfile(nextProfile)
      setTables(nextTables)
      setReservations(result.reservations)
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }, [admin, restaurant, today])

  useEffect(() => {
    void load()
  }, [load])

  if (error) {
    return (
      <main className="page-wide">
        <RetryBanner message={error} onRetry={() => void load()} />
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="page-wide">
        <Spinner />
      </main>
    )
  }

  const tonight = reservations
    .filter((item) => item.date === today && item.status !== 'CANCELLED')
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot))
  const guests = tonight.reduce((sum, item) => sum + item.guests, 0)
  const activeTables = tables.filter((table) => table.isActive)
  const seats = activeTables.reduce((sum, table) => sum + table.maxSeats, 0)
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index)
    const booked = reservations.filter((item) => item.date === date && item.status !== 'CANCELLED').length
    const percent = activeTables.length === 0 ? 0 : Math.round((booked / activeTables.length) * 100)
    return { date, percent }
  })
  const weekAvg = Math.round(week.reduce((sum, day) => sum + day.percent, 0) / week.length)

  return (
    <main className="page-wide">
      <div>
        <p className="muted">לוח ניהול · {formatLongDate(today)}</p>
        <h1 className="page-title">{profile.name}</h1>
      </div>
      <div className="kpi-grid">
        <div className="kpi">
          <span className="muted">הזמנות הערב</span>
          <strong>{tonight.length}</strong>
        </div>
        <div className="kpi">
          <span className="muted">סועדים צפויים</span>
          <strong>{guests}</strong>
        </div>
        <div className="kpi">
          <span className="muted">תפוסה השבוע</span>
          <strong>{weekAvg}%</strong>
        </div>
        <div className="kpi">
          <span className="muted">שולחנות פעילים</span>
          <strong>{activeTables.length}</strong>
        </div>
      </div>
      <section className="card stack">
        <div className="spread">
          <h2 className="section-title">תפוסה שבועית</h2>
        </div>
        <div className="bars">
          {week.map((day) => (
            <div key={day.date} className={`bar${day.date === today ? ' today' : ''}`}>
              <span>{day.percent}%</span>
              <i style={{ height: `${Math.max(8, day.percent)}px` }} />
              <span className="muted">{day.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="stack">
        <div className="spread">
          <h2 className="section-title">הערב</h2>
          <Link to="/admin/reservations">לכל ההזמנות</Link>
        </div>
        {tonight.length === 0 ? <p className="muted">אין הזמנות להיום</p> : null}
        {tonight.map((item) => (
          <article key={item.reservationId} className="card spread">
            <div>
              <strong className="ltr">{item.timeSlot}</strong>
              <p>
                {item.customerName} · {partyLabel(item.guests)} · שולחן {item.tableId}
              </p>
            </div>
            <StatusBadge status={item.status} />
          </article>
        ))}
      </section>
      <section className="card stack">
        <div className="spread">
          <h2 className="section-title">קיבולת ושעות פעילות</h2>
          <Link to="/admin/settings">עריכה</Link>
        </div>
        <div className="spread">
          <span>שולחנות</span>
          <span>
            {activeTables.length} · {seats} מקומות
          </span>
        </div>
        <div className="spread">
          <span>שעות פעילות</span>
          <span className="ltr">
            {profile.openHour}–{profile.closeHour}
          </span>
        </div>
        <div className="spread">
          <span>זמן ישיבה</span>
          <span>{profile.slotDurationMinutes} דקות</span>
        </div>
      </section>
    </main>
  )
}
