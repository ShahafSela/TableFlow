// Implements: F-03, F-04, F-05
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { RetryBanner, Spinner } from '../../components/Feedback'
import { formatLongDate, partyLabel } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { useServices } from '../../app/useServices'
import type { Reservation } from '../../services/types'

export function ConfirmedPage() {
  const { id = '' } = useParams()
  const { reservations } = useServices()
  const [reservation, setReservation] = useState<Reservation | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setReservation(await reservations.getById(id))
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

  if (!reservation) {
    return (
      <main className="page">
        <Spinner />
      </main>
    )
  }

  return (
    <main className="page">
      <h1 className="page-title">השולחן שלך שמור</h1>
      <p className="muted">ההזמנה נשמרה במערכת. אפשר לנהל אותה מאזור ההזמנות שלי.</p>
      <div className="card stack">
        <strong>{formatLongDate(reservation.date)}</strong>
        <span>
          <span className="ltr">{reservation.timeSlot}</span> · {partyLabel(reservation.guests)} · שולחן{' '}
          {reservation.tableId}
        </span>
      </div>
      <div className="stack">
        <h2 className="section-title">מה קורה עכשיו</h2>
        <p>השולחן נשמר · אף אחד אחר לא יכול לתפוס אותו במשבצת הזו</p>
        <p className="muted">תזכורות ועדכוני אימייל יופיעו כשיכולות השרת האלה יהיו פעילות.</p>
      </div>
      <Link to="/reservations">
        <Button block>להזמנות שלי</Button>
      </Link>
      <Link to="/">
        <Button block variant="secondary">
          חזרה לדף הבית
        </Button>
      </Link>
    </main>
  )
}
