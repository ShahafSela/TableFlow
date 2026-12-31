// Implements: F-06 (single reservation)
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useServices } from '../../app/useServices'
import { Button, ButtonLink } from '../../components/Button'
import { Loading, RetryBanner } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { formatLongDate, partyLabel } from '../../lib/dates'
import { useResource } from '../../lib/useResource'
import pages from '../../styles/pages.module.css'
import { CancelDialog } from './CancelDialog'
import { isOpen } from './isOpen'
import { useRestaurantNames } from './useRestaurantNames'

export function ReservationDetailPage() {
  const { id = '' } = useParams()
  const { reservations } = useServices()
  const resource = useResource(() => reservations.getById(id), id)
  const nameOf = useRestaurantNames()
  const [cancelling, setCancelling] = useState(false)
  const item = resource.data

  if (resource.error || !item) {
    return (
      <main className={pages.narrow}>
        {resource.error ? <RetryBanner message={resource.error} onRetry={resource.reload} /> : <Loading />}
        <ButtonLink to="/reservations" block variant="secondary">
          חזרה להזמנות
        </ButtonLink>
      </main>
    )
  }

  const restaurantName = nameOf(item.restaurantId)
  const rows: Array<[string, string, boolean?]> = [
    ...(restaurantName ? [['מסעדה', restaurantName] as [string, string]] : []),
    ['תאריך', formatLongDate(item.date)],
    ['שעה', item.timeSlot, true],
    ['סועדים', partyLabel(item.guests)],
    ['שם', item.customerName],
    ['טלפון', item.phone, true],
    ['אימייל', item.customerEmail, true],
  ]

  return (
    <main className={pages.narrow}>
      <div className={pages.between}>
        <h1 className={pages.title}>פרטי הזמנה</h1>
        <StatusBadge status={item.status} />
      </div>
      <dl className={pages.list}>
        {rows.map(([label, value, ltr]) => (
          <div key={label} className={pages.listItem}>
            <dt className={pages.muted}>{label}</dt>
            <dd>{ltr ? <bdi className={pages.num}>{value}</bdi> : value}</dd>
          </div>
        ))}
      </dl>
      {isOpen(item) ? (
        <>
          <ButtonLink to={`/reservations/${item.reservationId}/edit`} block>
            שינוי הזמנה
          </ButtonLink>
          <Button variant="danger" block onClick={() => setCancelling(true)}>
            ביטול הזמנה
          </Button>
        </>
      ) : null}
      <ButtonLink to="/reservations" block variant="secondary">
        חזרה להזמנות
      </ButtonLink>
      {cancelling ? (
        <CancelDialog
          item={item}
          onClose={() => setCancelling(false)}
          onDone={() => {
            setCancelling(false)
            resource.reload()
          }}
        />
      ) : null}
    </main>
  )
}
