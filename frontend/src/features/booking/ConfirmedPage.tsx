// Implements: F-03, F-04, F-05 (confirmation; email services are not claimed until live)
import { useLocation, useParams } from 'react-router-dom'
import { useServices } from '../../app/useServices'
import { ButtonLink } from '../../components/Button'
import { Loading, RetryBanner } from '../../components/Feedback'
import { formatShortDate, partyLabel, weekdayShort } from '../../lib/dates'
import { useResource } from '../../lib/useResource'
import type { Reservation } from '../../services/types'
import pages from '../../styles/pages.module.css'

export function ConfirmedPage() {
  const { id = '' } = useParams()
  const { reservations, mode } = useServices()
  const booked = useLocation().state as Pick<Reservation, 'date' | 'timeSlot' | 'guests'> | null
  const resource = useResource(async () => booked ?? (await reservations.getById(id)), id)
  const item = resource.data

  if (resource.error) {
    return (
      <main className={pages.narrow}>
        <RetryBanner message={resource.error} onRetry={resource.reload} />
      </main>
    )
  }
  if (!item) {
    return (
      <main className={pages.narrow}>
        <Loading />
      </main>
    )
  }

  return (
    <main className={pages.narrow}>
      <span className={pages.mark} aria-hidden="true">
        ✓
      </span>
      <h1 className={pages.title}>השולחן שלך שמור</h1>
      <p className={pages.lead}>נתראה ביום {weekdayShort(item.date)}.</p>
      <dl className={pages.facts}>
        <div>
          <dt>תאריך</dt>
          <dd>
            <bdi className={pages.num}>{formatShortDate(item.date)}</bdi>
          </dd>
        </div>
        <div>
          <dt>שעה</dt>
          <dd>
            <bdi className={pages.num}>{item.timeSlot}</bdi>
          </dd>
        </div>
        <div>
          <dt>סועדים</dt>
          <dd>{partyLabel(item.guests)}</dd>
        </div>
      </dl>
      <h2 className={pages.section}>מה קורה עכשיו</h2>
      <ol className={pages.timeline}>
        <li data-done="true">
          <strong>ההזמנה נשמרה</strong>
          <span className={pages.muted}>המועד מוחזק עבורכם.</span>
        </li>
        <li>
          <strong>ניהול ההזמנה</strong>
          <span className={pages.muted}>
            {mode.dataMode === 'mock' ? 'שינוי או ביטול מ״ההזמנות שלי״.' : 'שינוי וביטול מקוונים עדיין לא זמינים. פנו למסעדה.'}
          </span>
        </li>
        <li>
          <strong>אישור ותזכורת במייל</strong>
          <span className={pages.muted}>
            {mode.dataMode === 'mock'
              ? 'שירות המיילים עדיין לא פעיל, לכן לא נשלחה הודעה.'
              : 'אמורים להישלח לכתובת החשבון. השירות עדיין בהרצה, וייתכן שלא יגיעו.'}
          </span>
        </li>
      </ol>
      {mode.dataMode === 'mock' ? (
        <ButtonLink to="/reservations" block>
          להזמנות שלי
        </ButtonLink>
      ) : null}
      <ButtonLink to="/" block variant="secondary">
        חזרה לדף הבית
      </ButtonLink>
    </main>
  )
}
