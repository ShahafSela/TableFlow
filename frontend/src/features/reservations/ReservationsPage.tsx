// Implements: F-06
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/Button'
import { EmptyState, RetryBanner, Spinner } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { formatLongDate, partyLabel, todayIso } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { useServices } from '../../app/useServices'
import type { Reservation } from '../../services/types'

export function ReservationsPage() {
  const { reservations } = useServices()
  const [items, setItems] = useState<Reservation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setItems(await reservations.listMine())
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }, [reservations])

  useEffect(() => {
    void load()
  }, [load])

  async function cancel(id: string) {
    try {
      await reservations.cancel(id)
      setCancelId(null)
      await load()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const today = todayIso()
  const upcoming = (items ?? []).filter((item) => item.date >= today && item.status !== 'CANCELLED')
  const past = (items ?? []).filter((item) => item.date < today || item.status === 'CANCELLED')

  return (
    <main className="page">
      <h1 className="page-title">ההזמנות שלי</h1>
      {error ? <RetryBanner message={error} onRetry={() => void load()} /> : null}
      {!items && !error ? <Spinner /> : null}
      {items ? (
        <>
          <h2 className="section-title">קרובות</h2>
          {upcoming.length === 0 ? (
            <EmptyState
              title="אין הזמנות קרובות"
              action={
                <Link to="/">
                  <Button>להזמנת שולחן</Button>
                </Link>
              }
            />
          ) : (
            upcoming.map((item) => (
              <article key={item.reservationId} className="card stack">
                <div className="spread">
                  <Link to={`/reservations/${item.reservationId}`}>
                    <strong>{formatLongDate(item.date)}</strong>
                  </Link>
                  <StatusBadge status={item.status} />
                </div>
                <p className="muted">
                  <span className="ltr">{item.timeSlot}</span> · {partyLabel(item.guests)} · שולחן {item.tableId}
                </p>
                {cancelId === item.reservationId ? (
                  <div className="stack">
                    <p>לבטל את ההזמנה? השולחן יחזור להיות פנוי לאחרים.</p>
                    <div className="row">
                      <Button variant="danger" type="button" onClick={() => void cancel(item.reservationId)}>
                        כן, לבטל
                      </Button>
                      <Button variant="secondary" type="button" onClick={() => setCancelId(null)}>
                        להשאיר
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="row">
                    <Link to={`/reservations/${item.reservationId}/edit`}>
                      <Button variant="secondary">שינוי</Button>
                    </Link>
                    <Button variant="ghost" type="button" onClick={() => setCancelId(item.reservationId)}>
                      ביטול
                    </Button>
                  </div>
                )}
              </article>
            ))
          )}

          <h2 className="section-title">קודמות</h2>
          {past.length === 0 ? <p className="muted">אין הזמנות קודמות</p> : null}
          {past.map((item) => (
            <article key={item.reservationId} className="card spread">
              <div>
                <strong>{formatLongDate(item.date)}</strong>
                <p className="muted">
                  <span className="ltr">{item.timeSlot}</span> · {partyLabel(item.guests)}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </article>
          ))}
        </>
      ) : null}
    </main>
  )
}
