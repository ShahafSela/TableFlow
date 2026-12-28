// Implements: F-08, F-10 (reservations by date range with check-in, edit and cancel)
import { Fragment, useEffect, useState } from 'react'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Banner, EmptyState, Loading, RetryBanner } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { TextField } from '../../components/TextField'
import { addDays, formatLongDate, todayIso } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { statusLabel } from '../../lib/status'
import { useResource } from '../../lib/useResource'
import { isValidDate } from '../../lib/validation'
import type { ManagerReservationAction, Reservation, ReservationStatus } from '../../services/types'
import pages from '../../styles/pages.module.css'
import { canReleaseTable, isLive } from '../../lib/noShow'
import { EditReservationDialog } from './EditReservationDialog'
import { ReleaseTableDialog } from './ReleaseTableDialog'

const FILTERS: Array<'all' | ReservationStatus> = ['all', 'CONFIRMED', 'CHECKED_IN', 'NO_SHOW', 'CANCELLED']

export function AdminReservationsPage() {
  const { admin, restaurant, mode } = useServices()
  // F-10 (check-in, edit, cancel) has no backend yet
  const canManage = mode.dataMode !== 'live'
  const today = todayIso()
  const presets = [
    { label: 'היום', from: today, to: today },
    { label: '7 הימים הקרובים', from: today, to: addDays(today, 6) },
    { label: '14 הימים האחרונים', from: addDays(today, -13), to: today },
  ]
  const [range, setRange] = useState({ from: today, to: today })
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  const [editing, setEditing] = useState<Reservation | null>(null)
  const [cancelling, setCancelling] = useState<Reservation | null>(null)
  const [releasing, setReleasing] = useState<Reservation | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [actionError, setActionError] = useState<string | null>(null)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const validRange = isValidDate(range.from) && isValidDate(range.to) && range.from <= range.to

  const resource = useResource(
    async () => {
      const [profile, tables, result] = await Promise.all([
        restaurant.getRestaurant(),
        admin.listTables(),
        validRange ? admin.listReservations(range) : Promise.resolve({ reservations: [], occupancy: [] }),
      ])
      return { profile, tables, reservations: result.reservations }
    },
    `${range.from}|${range.to}`,
  )
  const data = resource.data

  async function patch(item: Reservation, action: ManagerReservationAction) {
    setActionError(null)
    try {
      await admin.patchReservation(item.reservationId, action)
      resource.reload()
    } catch (caught) {
      setActionError(errorMessage(caught))
    }
  }

  const rows = (data?.reservations ?? [])
    .filter((item) => filter === 'all' || item.status === filter)
    .filter((item) => `${item.customerName} ${item.phone}`.includes(query.trim()))
    .sort((a, b) => `${a.date}${a.timeSlot}`.localeCompare(`${b.date}${b.timeSlot}`))
  const tableNumber = (tableId: string) => data?.tables.find((table) => table.tableId === tableId)?.tableNumber ?? tableId

  return (
    <main className={pages.wide}>
      <div className={pages.head}>
        <h1 className={pages.title}>הזמנות</h1>
        <p className={pages.muted}>
          {rows.length} הזמנות · {rows.filter(isLive).reduce((sum, item) => sum + item.guests, 0)} סועדים
        </p>
      </div>

      <div className={pages.toolbar}>
        <div className={pages.segmented} role="group" aria-label="טווח תאריכים">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={range.from === preset.from && range.to === preset.to}
              onClick={() => setRange({ from: preset.from, to: preset.to })}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <TextField label="מתאריך" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <TextField label="עד תאריך" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        <TextField label="חיפוש" type="search" placeholder="שם או טלפון" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className={pages.segmented} role="group" aria-label="סינון לפי סטטוס">
          {FILTERS.filter((value) => canManage || value !== 'CHECKED_IN').map((value) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {value === 'all' ? 'הכל' : statusLabel(value)}
            </button>
          ))}
        </div>
      </div>

      {!validRange ? <Banner>תאריך ההתחלה חייב להיות לפני תאריך הסיום.</Banner> : null}
      {actionError ? <Banner>{actionError}</Banner> : null}
      {resource.error ? <RetryBanner message={resource.error} onRetry={resource.reload} /> : null}
      {!data && !resource.error ? <Loading rows={6} /> : null}
      {data && resource.fresh && rows.length === 0 ? (
        <EmptyState title="אין הזמנות להצגה" body="נסו טווח תאריכים אחר או נקו את הסינון." />
      ) : null}
      {data && rows.length > 0 ? (
        <div className={pages.tableWrap}>
          <table className={pages.table}>
            <thead>
              <tr>
                <th scope="col">שעה</th>
                <th scope="col">לקוח</th>
                <th scope="col">סועדים</th>
                <th scope="col">שולחן</th>
                <th scope="col">סטטוס</th>
                <th scope="col" aria-label="פעולות" />
              </tr>
            </thead>
            <tbody>
              {rows.map((item, index) => (
                <Fragment key={item.reservationId}>
                  {item.date !== rows[index - 1]?.date ? (
                    <tr className={pages.group}>
                      <td colSpan={6}>{formatLongDate(item.date)}</td>
                    </tr>
                  ) : null}
                  <tr className={isLive(item) ? undefined : pages.dim}>
                    <td>
                      <bdi className={pages.num}>{item.timeSlot}</bdi>
                    </td>
                    <td>
                      <strong>{item.customerName}</strong>
                      <div className={pages.muted}>
                        <bdi className={pages.num}>{item.phone}</bdi>
                      </div>
                    </td>
                    <td>{item.guests}</td>
                    <td>{tableNumber(item.tableId)}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      {isLive(item) ? (
                        <div className={pages.actions}>
                          {canManage && item.status === 'CONFIRMED' && item.date === today ? (
                            <Button variant="secondary" small onClick={() => void patch(item, { action: 'CHECK_IN' })}>
                              סימון הגעה
                            </Button>
                          ) : null}
                          {canReleaseTable(item, now) ? (
                            <Button variant="secondary" small onClick={() => setReleasing(item)}>
                              שחרור שולחן
                            </Button>
                          ) : null}
                          {canManage ? (
                            <Button variant="ghost" small onClick={() => setEditing(item)}>
                              עריכה
                            </Button>
                          ) : null}
                          {canManage && item.status === 'CONFIRMED' ? (
                            <Button variant="ghost" small onClick={() => setCancelling(item)}>
                              ביטול
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {editing && data ? (
        <EditReservationDialog
          item={editing}
          profile={data.profile}
          tables={data.tables}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            resource.reload()
          }}
        />
      ) : null}
      {releasing ? (
        <ReleaseTableDialog
          item={releasing}
          onClose={() => setReleasing(null)}
          onDone={() => {
            setReleasing(null)
            resource.reload()
          }}
        />
      ) : null}
      {cancelling ? (
        <Dialog title="לבטל את ההזמנה?" onClose={() => setCancelling(null)}>
          <div className={pages.stack}>
            <p>
              {cancelling.customerName}, {formatLongDate(cancelling.date)} בשעה{' '}
              <bdi className={pages.num}>{cancelling.timeSlot}</bdi>.
            </p>
            <div className={pages.equal}>
              <Button variant="secondary" onClick={() => setCancelling(null)}>
                להשאיר
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setCancelling(null)
                  void patch(cancelling, { action: 'CANCEL' })
                }}
              >
                כן, לבטל
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </main>
  )
}
