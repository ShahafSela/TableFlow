import type { ReservationStatus } from '../services/types'
import { statusClass, statusLabel } from '../lib/status'

export function StatusBadge({ status }: { status: ReservationStatus }) {
  return <span className={statusClass(status)}>{statusLabel(status)}</span>
}
