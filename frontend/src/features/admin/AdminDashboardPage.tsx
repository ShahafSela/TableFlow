// Implements: F-08, F-09, F-10 (today's overview, weekly occupancy, capacity summary, check-in)
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useServices } from '../../app/useServices'
import {
  addDays,
  formatLongDate,
  formatShortDate,
  parseIsoDate,
  slotMinutes,
  startOfWeek,
  todayIso,
  weekdayShort,
} from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { canReleaseTable, isLive } from '../../lib/noShow'
import { generateTimeSlots } from '../../lib/slots'
import { useResource } from '../../lib/useResource'
import type { OccupancyStat, Reservation, ReservationStatus, Restaurant, RestaurantTable } from '../../services/types'
import styles from './AdminDashboardPage.module.css'
import { ReleaseTableDialog } from './ReleaseTableDialog'

type DashboardData = {
  profile: Restaurant
  tables: RestaurantTable[]
  reservations: Reservation[]
  occupancy: OccupancyStat[]
}

const STATUS_LABEL: Record<ReservationStatus, string> = {
  CONFIRMED: 'מאושר',
  CHECKED_IN: 'הגיע',
  CANCELLED: 'בוטל',
  NO_SHOW: 'לא הגיע',
}

function guestsLabel(count: number): string {
  return count === 1 ? 'סועד אחד' : `${count} סועדים`
}

export function AdminDashboardPage() {
  const { admin, restaurant } = useServices()
  const today = todayIso()
  const weekStart = startOfWeek(today)
  const [now, setNow] = useState(() => new Date())
  const [releasing, setReleasing] = useState<Reservation | null>(null)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const [overrides, setOverrides] = useState<Record<string, ReservationStatus>>({})
  const [pending, setPending] = useState<Record<string, boolean>>({})
  const [actionError, setActionError] = useState<string | null>(null)

  const dashboard = useResource<DashboardData>(async () => {
    const [profile, tables, result] = await Promise.all([
      restaurant.getRestaurant(),
      admin.listTables(),
      admin.listReservations({ from: weekStart, to: addDays(weekStart, 6) }),
    ])
    return { profile, tables, reservations: result.reservations, occupancy: result.occupancy }
  }, `dashboard|${weekStart}`)

  async function checkIn(reservation: Reservation) {
    setActionError(null)
    setPending((value) => ({ ...value, [reservation.reservationId]: true }))
    setOverrides((value) => ({ ...value, [reservation.reservationId]: 'CHECKED_IN' }))
    try {
      await admin.patchReservation(reservation.reservationId, { action: 'CHECK_IN' })
    } catch (caught) {
      setOverrides((value) => {
        const next = { ...value }
        delete next[reservation.reservationId]
        return next
      })
      setActionError(`לא ניתן לסמן הגעה עבור ${reservation.customerName}. ${errorMessage(caught)}`)
    } finally {
      setPending((value) => ({ ...value, [reservation.reservationId]: false }))
    }
  }

  const header = (
    <header className={styles.header}>
      <div>
        <p className={styles.eyebrow}>{formatLongDate(today)}</p>
        <h1 className={styles.title}>סקירה</h1>
      </div>
      <button
        type="button"
        className={styles.ghostButton}
        onClick={dashboard.reload}
        disabled={dashboard.loading}
      >
        {dashboard.loading ? 'מרענן…' : 'רענון'}
      </button>
    </header>
  )

  if (dashboard.error && !dashboard.data) {
    return (
      <main className={styles.page}>
        {header}
        <div className={styles.errorPanel} role="alert">
          <p className={styles.errorTitle}>לא הצלחנו לטעון את נתוני היום</p>
          <p>{dashboard.error}</p>
          <button type="button" className={styles.ghostButton} onClick={dashboard.reload}>
            נסו שוב
          </button>
        </div>
      </main>
    )
  }

  if (!dashboard.data) {
    return (
      <main className={styles.page} aria-busy="true">
        {header}
        <div className={styles.skeletonStrip} />
        <div className={styles.skeletonBlock} />
      </main>
    )
  }

  const { profile, tables, reservations: raw, occupancy } = dashboard.data
  const reservations = raw.map((item) =>
    overrides[item.reservationId] ? { ...item, status: overrides[item.reservationId] } : item,
  )
  // One column per seating keeps the map readable; other start times are added below.
  const slots = generateTimeSlots(profile, profile.slotDurationMinutes)
  const activeTables = tables
    .filter((table) => table.isActive)
    .sort((a, b) => a.tableNumber - b.tableNumber)
  const seats = activeTables.reduce((sum, table) => sum + table.maxSeats, 0)
  const tableNumber = (tableId: string) => tables.find((table) => table.tableId === tableId)?.tableNumber ?? tableId
  const occupancyOn = (date: string) => occupancy.find((row) => row.date === date)?.percent ?? 0

  const todays = reservations
    .filter((item) => item.date === today)
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot) || Number(a.tableId) - Number(b.tableId))
  const live = todays.filter(isLive)
  const cancelled = todays.filter((item) => item.status === 'CANCELLED').length
  const noShows = todays.filter((item) => item.status === 'NO_SHOW').length
  const arrived = live.filter((item) => item.status === 'CHECKED_IN')
  const expectedGuests = live.reduce((sum, item) => sum + item.guests, 0)
  const arrivedGuests = arrived.reduce((sum, item) => sum + item.guests, 0)

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index)
    return { date, value: occupancyOn(date) }
  })
  const weekValue = Math.round(week.reduce((sum, day) => sum + day.value, 0) / week.length)

  // Bookings can start on any quarter hour, so the seating grid alone would hide some
  const times = [...new Set([...slots, ...live.map((item) => item.timeSlot)])].sort()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const currentSlot = [...times].reverse().find((slot) => {
    const start = slotMinutes(slot)
    return nowMinutes >= start && nowMinutes < start + profile.slotDurationMinutes
  })
  const nextSlot = times.find((slot) => slotMinutes(slot) > nowMinutes)
  const nextCount = nextSlot ? live.filter((item) => item.timeSlot === nextSlot).length : 0

  const bySlot = times
    .map((slot) => ({ slot, items: live.filter((item) => item.timeSlot === slot) }))
    .filter((group) => group.items.length > 0)

  const cell = (tableId: string, slot: string) =>
    live.find((item) => item.tableId === tableId && item.timeSlot === slot)
  /** A booking that started before this column and is still seated. */
  const seated = (tableId: string, slot: string) =>
    live.find((item) => {
      const elapsed = slotMinutes(slot) - slotMinutes(item.timeSlot)
      return item.tableId === tableId && elapsed > 0 && elapsed < profile.slotDurationMinutes
    })

  return (
    <main className={styles.page}>
      {header}

      <section className={styles.kpis} aria-label="נתוני היום">
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>הזמנות היום</p>
          <p className={styles.kpiValue}>{live.length}</p>
          <p className={styles.kpiNote}>
            {guestsLabel(expectedGuests)}
            {cancelled === 1 ? ' · ביטול אחד' : cancelled > 1 ? ` · ${cancelled} ביטולים` : ''}
            {noShows > 0 ? ` · ${noShows} לא הגיעו` : ''}
          </p>
        </div>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>הגיעו</p>
          <p className={styles.kpiValue}>
            {arrived.length}
            <span className={styles.kpiOf}>/{live.length}</span>
          </p>
          <p className={styles.kpiNote}>{guestsLabel(arrivedGuests)} עד כה</p>
        </div>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>תפוסה היום</p>
          <p className={styles.kpiValue}>
            {occupancyOn(today)}
            <span className={styles.kpiOf}>%</span>
          </p>
          <p className={styles.kpiNote}>
            מזמן השולחנות הפעילים
          </p>
        </div>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>תפוסה השבוע</p>
          <p className={styles.kpiValue}>
            {weekValue}
            <span className={styles.kpiOf}>%</span>
          </p>
          <p className={styles.kpiNote}>
            <bdi className={styles.num}>
              {formatShortDate(weekStart)}–{formatShortDate(addDays(weekStart, 6))}
            </bdi>
          </p>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="floor-title">
        <div className={styles.panelHead}>
          <div>
            <h2 id="floor-title" className={styles.panelTitle}>
              מפת שולחנות להיום
            </h2>
            <p className={styles.panelNote}>
              {nextSlot
                ? `המשמרת הבאה ב־${nextSlot} · ${
                    nextCount === 0 ? 'אין הזמנות' : nextCount === 1 ? 'הזמנה אחת' : `${nextCount} הזמנות`
                  }`
                : 'כל המשמרות של היום התחילו'}
            </p>
          </div>
          <ul className={styles.legend} aria-label="מקרא">
            <li>
              <i data-tone="free" />
              פנוי
            </li>
            <li>
              <i data-tone="booked" />
              מוזמן
            </li>
            <li>
              <i data-tone="arrived" />
              הגיע
            </li>
          </ul>
        </div>
        <div className={styles.floorScroll}>
          <table className={styles.floor}>
            <thead>
              <tr>
                <th scope="col" className={styles.floorCorner}>
                  שולחן
                </th>
                {times.map((slot) => (
                  <th
                    key={slot}
                    scope="col"
                    className={slot === currentSlot ? styles.nowCol : undefined}
                  >
                    <bdi className={styles.num}>{slot}</bdi>
                    {slot === currentSlot ? <span className={styles.nowTag}>עכשיו</span> : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeTables.map((table) => (
                <tr key={table.tableId}>
                  <th scope="row" className={styles.floorRow}>
                    <span className={styles.tableNo}>{table.tableNumber}</span>
                    <span className={styles.tableSeats}>{table.maxSeats} מק׳</span>
                  </th>
                  {times.map((slot) => {
                    const booking = cell(table.tableId, slot)
                    const ongoing = booking ? undefined : seated(table.tableId, slot)
                    return (
                      <td key={slot} className={slot === currentSlot ? styles.nowCol : undefined}>
                        {booking ? (
                          <div
                            className={styles.booking}
                            data-tone={booking.status === 'CHECKED_IN' ? 'arrived' : 'booked'}
                            title={`${booking.customerName} · ${guestsLabel(booking.guests)} · ${STATUS_LABEL[booking.status]}`}
                          >
                            <span className={styles.bookingName}>{booking.customerName}</span>
                            <span className={styles.bookingGuests}>{booking.guests}</span>
                          </div>
                        ) : ongoing ? (
                          <div
                            className={styles.booking}
                            data-tone={ongoing.status === 'CHECKED_IN' ? 'arrived' : 'booked'}
                            title={`${ongoing.customerName} · מ־${ongoing.timeSlot}`}
                          >
                            <span className={styles.bookingName}>המשך</span>
                          </div>
                        ) : (
                          <div className={styles.free} aria-label="פנוי" />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="today-title">
          <div className={styles.panelHead}>
            <div>
              <h2 id="today-title" className={styles.panelTitle}>
                הזמנות היום
              </h2>
              <p className={styles.panelNote}>
                {live.length} הזמנות · {guestsLabel(expectedGuests)}
              </p>
            </div>
            <Link to="/admin/reservations" className={styles.textLink}>
              לכל ההזמנות
            </Link>
          </div>

          {actionError ? (
            <p className={styles.actionError} role="alert">
              {actionError}
            </p>
          ) : null}

          {bySlot.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>אין הזמנות להיום</p>
              <p>הזמנות חדשות יופיעו כאן ברגע שיתקבלו.</p>
            </div>
          ) : (
            <ol className={styles.agenda}>
              {bySlot.map((group) => (
                <li key={group.slot} className={styles.agendaGroup}>
                  <p className={styles.agendaTime}>
                    <bdi className={styles.num}>{group.slot}</bdi>
                    {group.slot === currentSlot ? <span className={styles.nowTag}>עכשיו</span> : null}
                  </p>
                  <ul className={styles.agendaItems}>
                    {group.items.map((item) => (
                      <li key={item.reservationId} className={styles.agendaItem}>
                        <div className={styles.guest}>
                          <span className={styles.guestName}>{item.customerName}</span>
                          <span className={styles.guestMeta}>
                            {guestsLabel(item.guests)} · שולחן {tableNumber(item.tableId)}
                          </span>
                        </div>
                        {item.status === 'CHECKED_IN' ? (
                          <span className={styles.status} data-status="arrived">
                            הגיע
                          </span>
                        ) : (
                          <div className={styles.itemActions}>
                            {canReleaseTable(item, now) ? (
                              <button type="button" className={styles.checkIn} onClick={() => setReleasing(item)}>
                                שחרור שולחן
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className={styles.checkIn}
                              disabled={pending[item.reservationId]}
                              onClick={() => void checkIn(item)}
                            >
                              סימון הגעה
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className={styles.aside}>
          <section className={styles.panel} aria-labelledby="week-title">
            <div className={styles.panelHead}>
              <div>
                <h2 id="week-title" className={styles.panelTitle}>
                  תפוסה שבועית
                </h2>
                <p className={styles.panelNote}>
                  <bdi className={styles.num}>
                    {parseIsoDate(weekStart).getDate()}–{formatShortDate(addDays(weekStart, 6))}
                  </bdi>
                </p>
              </div>
            </div>
            <ol className={styles.bars}>
              {week.map((day) => (
                <li
                  key={day.date}
                  className={styles.bar}
                  data-today={day.date === today}
                  aria-label={`${formatLongDate(day.date)}: ${day.value}%`}
                >
                  <span className={styles.barValue}>{day.value}%</span>
                  <span className={styles.barTrack}>
                    <span className={styles.barFill} style={{ height: `${Math.max(4, day.value)}%` }} />
                  </span>
                  <span className={styles.barDay}>{weekdayShort(day.date)}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.panel} aria-labelledby="capacity-title">
            <div className={styles.panelHead}>
              <h2 id="capacity-title" className={styles.panelTitle}>
                קיבולת ושעות
              </h2>
              <Link to="/admin/settings" className={styles.textLink}>
                עריכה
              </Link>
            </div>
            <dl className={styles.facts}>
              <div>
                <dt>שולחנות פעילים</dt>
                <dd>
                  {activeTables.length} · {seats} מקומות
                </dd>
              </div>
              <div>
                <dt>שעות פעילות</dt>
                <dd>
                  <bdi className={styles.num}>
                    {profile.openHour}–{profile.closeHour}
                  </bdi>
                </dd>
              </div>
              <div>
                <dt>זמן ישיבה</dt>
                <dd>{profile.slotDurationMinutes} דקות</dd>
              </div>
              <div>
                <dt>משמרות ביום</dt>
                <dd>{slots.length}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
      {releasing ? (
        <ReleaseTableDialog
          item={releasing}
          onClose={() => setReleasing(null)}
          onDone={() => {
            setReleasing(null)
            dashboard.reload()
          }}
        />
      ) : null}
    </main>
  )
}
