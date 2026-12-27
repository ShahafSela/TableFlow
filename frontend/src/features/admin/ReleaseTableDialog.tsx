// Implements: F-11 (confirm releasing the table of a guest who did not arrive)
import { useState } from 'react'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Banner } from '../../components/Feedback'
import { formatLongDate } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { noShowMessage } from '../../lib/noShow'
import type { Reservation } from '../../services/types'
import pages from '../../styles/pages.module.css'

export function ReleaseTableDialog({
  item,
  onClose,
  onDone,
}: {
  item: Reservation
  onClose: () => void
  onDone: () => void
}) {
  const { admin } = useServices()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function release() {
    setPending(true)
    setError(null)
    try {
      await admin.markNoShow(item.reservationId)
      onDone()
    } catch (caught) {
      setError(noShowMessage(caught, errorMessage(caught)))
      setPending(false)
    }
  }

  return (
    <Dialog title="לשחרר את השולחן?" onClose={onClose}>
      <div className={pages.stack}>
        <p>
          {item.customerName}, {formatLongDate(item.date)} בשעה <bdi className={pages.num}>{item.timeSlot}</bdi>. ההזמנה
          תסומן כ״לא הגיע״ והשולחן יתפנה מיד להזמנות חדשות. אי אפשר לבטל את הפעולה.
        </p>
        {error ? <Banner>{error}</Banner> : null}
        <div className={pages.equal}>
          <Button variant="secondary" onClick={onClose}>
            להשאיר
          </Button>
          <Button variant="danger" disabled={pending} onClick={() => void release()}>
            שחרור שולחן
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
