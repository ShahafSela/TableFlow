// Implements: F-06, F-08, F-10 (reservation status)
import type { ReservationStatus } from '../services/types'
import { statusLabel } from '../lib/status'
import styles from './ui.module.css'

const TONE: Record<ReservationStatus, string> = {
  CONFIRMED: styles.confirmed,
  CHECKED_IN: styles.checked,
  CANCELLED: styles.cancelled,
  NO_SHOW: styles.cancelled,
}

export function StatusBadge({ status }: { status: ReservationStatus }) {
  return <span className={`${styles.status} ${TONE[status]}`}>{statusLabel(status)}</span>
}
