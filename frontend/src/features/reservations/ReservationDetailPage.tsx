// Implements: F-06
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { RetryBanner, Spinner } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { formatLongDate, partyLabel } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { useServices } from '../../app/useServices'
import type { Reservation } from '../../services/types'

export function ReservationDetailPage() {
  const { id = '' } = useParams()
  const { reservations } = useServices()
  const [item, setItem] = useState<Reservation | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setItem(await reservations.getById(id))
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }, [id, reservations])

  useEffect(() => {
    void load()
  }, [load])

  if (error) {
    return (
      <main className="page">
        <RetryBanner message={error} onRetry={() => void load()} />
      </main>
    )
  }

  if (!item) {
    return (
      <main className="page">
        <Spinner />
      </main>
    )
  }

  return (
    <main className="page">
      <div className="spread">
        <h1 className="page-title">פרטי הזמנה</h1>
        <StatusBadge status={item.status} />
      </div>
      <div className="card stack">
        <strong>{item.customerName}</strong>
        <span>{formatLongDate(item.date)}</span>
        <span>
          <span className="ltr">{item.timeSlot}</span> · {partyLabel(item.guests)} · שולחן {item.tableId}
        </span>
        <span className="ltr">{item.phone}</span>
        <span className="ltr">{item.customerEmail}</span>
      </div>
      {item.status === 'CONFIRMED' ? (
        <Link to={`/reservations/${item.reservationId}/edit`}>
          <Button block>שינוי הזמנה</Button>
        </Link>
      ) : null}
      <Link to="/reservations">
        <Button block variant="secondary">
          חזרה להזמנות
        </Button>
      </Link>
    </main>
  )
}
