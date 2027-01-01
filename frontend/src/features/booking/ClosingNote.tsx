// Implements: F-02, F-03, F-06 (warns that closing time shortens a late seating)
import { Banner } from '../../components/Feedback'
import { endsAtClosing } from '../../lib/slots'
import type { Restaurant } from '../../services/types'

export function ClosingNote({ time, profile }: { time: string | null; profile: Restaurant | undefined }) {
  if (!time || !profile || !endsAtClosing(time, profile)) return null
  return (
    <Banner tone="info">
      המסעדה נסגרת ב־<bdi>{profile.closeHour}</bdi>, לכן הישיבה תהיה קצרה מ־{profile.slotDurationMinutes} דקות.
    </Banner>
  )
}
