// Implements: F-06 (my upcoming and past reservations)
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useServices } from '../../app/useServices'
import { Button, ButtonLink } from '../../components/Button'
import { EmptyState, Loading, RetryBanner } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { formatLongDate, partyLabel, todayIso } from '../../lib/dates'
import { useResource } from '../../lib/useResource'
import type { Reservation } from '../../services/types'
import pages from '../../styles/pages.module.css'
import { CancelDialog } from './CancelDialog'
import { isOpen } from './isOpen'
import { useRestaurantNames } from './useRestaurantNames'

const when = (item: Reservation) => `${item.date}${item.timeSlot}`

export function ReservationsPage() {
  const { reservations } = useServices()
  const resource = useResource(() => reservations.listMine(), 'mine')
  const nameOf = useRestaurantNames()
  const [cancelling, setCancelling] = useState<Reservation | null>(null)
  const items = resource.data
  const today = todayIso()
  const isUpcoming = (item: Reservation) => item.date >= today && item.status !== 'CANCELLED' && item.status !== 'NO_SHOW'
  const upcoming = (items ?? []).filter(isUpcoming).sort((a, b) => when(a).localeCompare(when(b)))
  const past = (items ?? []).filter((item) => !isUpcoming(item)).sort((a, b) => when(b).localeCompare(when(a)))

  const details = (item: Reservation) => (
    <>
      {nameOf(item.restaurantId) ? `${nameOf(item.restaurantId)} · ` : null}
      <bdi className={pages.num}>{item.timeSlot}</bdi> · {partyLabel(item.guests)}
    </>
  )

  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>ההזמנות שלי</h1>
      {resource.error ? <RetryBanner message={resource.error} onRetry={resource.reload} /> : null}
      {!items && !resource.error ? <Loading /> : null}
      {items ? (
        <>
          <h2 className={pages.section}>קרובות</h2>
          {upcoming.length === 0 ? (
            <EmptyState title="אין הזמנות קרובות" body="השולחן הבא שלכם במרחק שתי לחיצות." action={<ButtonLink to="/">להזמנת שולחן</ButtonLink>} />
          ) : (
            upcoming.map((item) => (
              <article key={item.reservationId} className={pages.card}>
                <div className={pages.between}>
                  <Link to={`/reservations/${item.reservationId}`} className={pages.cardTitle}>
                    {formatLongDate(item.date)}
                  </Link>
                  <StatusBadge status={item.status} />
                </div>
                <p className={pages.muted}>{details(item)}</p>
                {isOpen(item) ? (
                  <div className={pages.equal}>
                    <ButtonLink to={`/reservations/${item.reservationId}/edit`} variant="secondary" small>
                      שינוי
                    </ButtonLink>
                    <Button variant="danger" small onClick={() => setCancelling(item)}>
                      ביטול
                    </Button>
                  </div>
                ) : null}
              </article>
            ))
          )}
          {past.length > 0 ? (
            <>
              <h2 className={pages.section}>קודמות ומבוטלות</h2>
              <ul className={pages.list}>
                {past.map((item) => (
                  <li key={item.reservationId} className={pages.listItem}>
                    <Link to={`/reservations/${item.reservationId}`}>
                      <strong>{formatLongDate(item.date)}</strong>
                      <p className={pages.muted}>{details(item)}</p>
                    </Link>
                    {item.status === 'CANCELLED' || item.status === 'NO_SHOW' ? (
                      <StatusBadge status={item.status} />
                    ) : (
                      <ButtonLink to={item.restaurantId ? `/restaurants/${encodeURIComponent(item.restaurantId)}?guests=${item.guests}` : '/'} variant="secondary" small>
                        להזמין שוב
                      </ButtonLink>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : null}
      {cancelling ? (
        <CancelDialog
          item={cancelling}
          onClose={() => setCancelling(null)}
          onDone={() => {
            setCancelling(null)
            resource.reload()
          }}
        />
      ) : null}
    </main>
  )
}
