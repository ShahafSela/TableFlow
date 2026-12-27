// Implements: F-06 (cancel confirmation)
import { useState } from 'react'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Banner } from '../../components/Feedback'
import { formatLongDate } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import type { Reservation } from '../../services/types'
import pages from '../../styles/pages.module.css'

export function CancelDialog({ item, onClose, onDone }: { item: Reservation; onClose: () => void; onDone: () => void }) {
  const { reservations } = useServices()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setPending(true)
    try {
      await reservations.cancel(item.reservationId)
      onDone()
    } catch (caught) {
      setError(errorMessage(caught))
      setPending(false)
    }
  }

  return (
    <Dialog title="לבטל את ההזמנה?" onClose={onClose}>
      <div className={pages.stack}>
        <p>
          {formatLongDate(item.date)} בשעה <bdi className={pages.num}>{item.timeSlot}</bdi>. הביטול משחרר את המקום לאחרים.
        </p>
        {error ? <Banner>{error}</Banner> : null}
        <div className={pages.equal}>
          <Button variant="secondary" onClick={onClose}>
            להשאיר
          </Button>
          <Button variant="danger" disabled={pending} onClick={() => void confirm()}>
            כן, לבטל
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
