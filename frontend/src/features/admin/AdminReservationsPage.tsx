// Implements: F-08, F-10
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '../../components/Button'
import { EmptyState, RetryBanner, Spinner } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { addDays, formatLongDate, partyLabel, todayIso } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { useServices } from '../../app/useServices'
import type { Reservation, ReservationStatus } from '../../services/types'

export function AdminReservationsPage() {
  const { admin } = useServices()
  const [items, setItems] = useState<Reservation[] | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | ReservationStatus>('all')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Reservation | null>(null)
  const today = todayIso()

  const load = useCallback(async () => {
    try {
      const result = await admin.listReservations({ from: addDays(today, -14), to: addDays(today, 14) })
      setItems(result.reservations)
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }, [admin, today])

  useEffect(() => {
    void load()
  }, [load])

  async function patch(id: string, action: 'CHECK_IN' | 'CANCEL') {
    try {
      await admin.patchReservation(id, { action })
      await load()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function saveEdit() {
    if (!editing) {
      return
    }
    try {
      await admin.patchReservation(editing.reservationId, {
        action: 'UPDATE',
        date: editing.date,
        timeSlot: editing.timeSlot,
        guests: editing.guests,
        tableId: editing.tableId,
        customerName: editing.customerName,
        phone: editing.phone,
      })
      setEditing(null)
      await load()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const rows = useMemo(() => {
    return (items ?? [])
      .filter((item) => (filter === 'all' ? true : item.status === filter))
      .filter((item) => item.customerName.includes(query.trim()))
      .sort((a, b) => `${b.date}${b.timeSlot}`.localeCompare(`${a.date}${a.timeSlot}`))
  }, [filter, items, query])

  return (
    <main className="page-wide">
      <h1 className="page-title">הזמנות</h1>
      {error ? <RetryBanner message={error} onRetry={() => void load()} /> : null}
      <label className="field">
        <span>חיפוש לפי שם לקוח</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="scroller">
        {(
          [
            ['all', 'הכל'],
            ['CONFIRMED', 'מאושר'],
            ['CHECKED_IN', 'הגיע'],
            ['CANCELLED', 'בוטל'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="chip"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {editing ? (
        <form
          className="card stack"
          onSubmit={(event) => {
            event.preventDefault()
            void saveEdit()
          }}
        >
          <h2 className="section-title">עדכון הזמנה</h2>
          <label className="field">
            <span>שם מלא</span>
            <input
              value={editing.customerName}
              onChange={(event) => setEditing({ ...editing, customerName: event.target.value })}
            />
          </label>
          <label className="field">
            <span>טלפון</span>
            <input
              className="ltr"
              value={editing.phone}
              onChange={(event) => setEditing({ ...editing, phone: event.target.value })}
            />
          </label>
          <label className="field">
            <span>סועדים</span>
            <input
              value={editing.guests}
              onChange={(event) => setEditing({ ...editing, guests: Number(event.target.value) })}
            />
          </label>
          <div className="row">
            <Button type="submit">שמירה</Button>
            <Button variant="secondary" type="button" onClick={() => setEditing(null)}>
              ביטול עריכה
            </Button>
          </div>
        </form>
      ) : null}
      {!items && !error ? <Spinner /> : null}
      {items && rows.length === 0 ? <EmptyState title="אין הזמנות שמתאימות לסינון" /> : null}
      <div className="stack hide-desktop">
        {rows.map((item) => (
          <article key={item.reservationId} className="card stack">
            <div className="spread">
              <strong>{item.customerName}</strong>
              <StatusBadge status={item.status} />
            </div>
            <p className="muted">
              {formatLongDate(item.date)} · <span className="ltr">{item.timeSlot}</span> · {partyLabel(item.guests)}
            </p>
            {item.status === 'CONFIRMED' ? (
              <div className="row">
                <Button type="button" onClick={() => void patch(item.reservationId, 'CHECK_IN')}>
                  סימון הגעה
                </Button>
                <Button variant="secondary" type="button" onClick={() => setEditing(item)}>
                  עריכה
                </Button>
                <Button variant="danger" type="button" onClick={() => void patch(item.reservationId, 'CANCEL')}>
                  ביטול
                </Button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
      <table className="res-table hide-mobile">
        <thead>
          <tr>
            <th>תאריך</th>
            <th>שעה</th>
            <th>לקוח</th>
            <th>סועדים</th>
            <th>שולחן</th>
            <th>סטטוס</th>
            <th>פעולות</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.reservationId}>
              <td>{item.date}</td>
              <td className="ltr">{item.timeSlot}</td>
              <td>{item.customerName}</td>
              <td>{item.guests}</td>
              <td>{item.tableId}</td>
              <td>
                <StatusBadge status={item.status} />
              </td>
              <td>
                {item.status === 'CONFIRMED' ? (
                  <div className="row">
                    <Button type="button" onClick={() => void patch(item.reservationId, 'CHECK_IN')}>
                      הגעה
                    </Button>
                    <Button variant="secondary" type="button" onClick={() => setEditing(item)}>
                      עריכה
                    </Button>
                    <Button variant="danger" type="button" onClick={() => void patch(item.reservationId, 'CANCEL')}>
                      ביטול
                    </Button>
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}
