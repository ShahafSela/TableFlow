// Implements: F-09 (add, edit, activate and deactivate tables)
import { useState, type FormEvent } from 'react'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Banner, Loading, RetryBanner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { addDays, todayIso } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { useResource } from '../../lib/useResource'
import type { RestaurantTable } from '../../services/types'
import pages from '../../styles/pages.module.css'

export function AdminTablesPage() {
  const { admin, mode } = useServices()
  const resource = useResource(async () => {
    const today = todayIso()
    const [tables, result] = await Promise.all([
      admin.listTables(),
      admin.listReservations({ from: today, to: addDays(today, 60) }),
    ])
    return { tables, upcoming: result.reservations.filter((item) => item.status === 'CONFIRMED') }
  }, 'tables')
  const [editing, setEditing] = useState<RestaurantTable | 'new' | null>(null)
  const [disabling, setDisabling] = useState<RestaurantTable | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const data = resource.data
  const tables = [...(data?.tables ?? [])].sort((a, b) => a.tableNumber - b.tableNumber)
  const active = tables.filter((table) => table.isActive)
  const booked = (table: RestaurantTable) => data?.upcoming.filter((item) => item.tableId === table.tableId).length ?? 0

  async function setActive(table: RestaurantTable, isActive: boolean) {
    setActionError(null)
    setDisabling(null)
    try {
      const { tableNumber, minSeats, maxSeats } = table
      await admin.updateTable(table.tableId, { tableNumber, minSeats, maxSeats, isActive })
      resource.reload()
    } catch (caught) {
      setActionError(errorMessage(caught))
    }
  }

  return (
    <main className={pages.wide}>
      <div className={pages.head}>
        <div>
          <h1 className={pages.title}>שולחנות</h1>
          <p className={pages.muted}>
            {active.length} פעילים · {active.reduce((sum, table) => sum + table.maxSeats, 0)} מקומות ישיבה
          </p>
        </div>
        <Button onClick={() => setEditing('new')} disabled={!data}>
          הוספת שולחן
        </Button>
      </div>
      {actionError ? <Banner>{actionError}</Banner> : null}
      {resource.error ? <RetryBanner message={resource.error} onRetry={resource.reload} /> : null}
      {!data && !resource.error ? <Loading rows={6} /> : null}
      {data ? (
        <div className={pages.tableWrap}>
          <table className={pages.table}>
            <thead>
              <tr>
                <th scope="col">שולחן</th>
                <th scope="col">סועדים</th>
                <th scope="col">הזמנות עתידיות</th>
                <th scope="col">מצב</th>
                <th scope="col" aria-label="פעולות" />
              </tr>
            </thead>
            <tbody>
              {tables.map((table) => (
                <tr key={table.tableId} className={table.isActive ? undefined : pages.dim}>
                  <td>
                    <strong>{table.tableNumber}</strong>
                  </td>
                  <td>
                    <bdi className={pages.num}>
                      {table.minSeats}–{table.maxSeats}
                    </bdi>
                  </td>
                  <td>{booked(table)}</td>
                  <td>{table.isActive ? 'פעיל' : 'מושבת'}</td>
                  <td>
                    <div className={pages.actions}>
                      <Button variant="ghost" small onClick={() => setEditing(table)}>
                        עריכה
                      </Button>
                      <Button
                        variant="ghost"
                        small
                        onClick={() =>
                          table.isActive && booked(table) > 0 ? setDisabling(table) : void setActive(table, !table.isActive)
                        }
                      >
                        {table.isActive ? 'השבתה' : 'הפעלה'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {editing ? (
        <TableDialog
          table={editing === 'new' ? null : editing}
          existing={tables}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            resource.reload()
          }}
        />
      ) : null}
      {disabling ? (
        <Dialog title={`להשבית את שולחן ${disabling.tableNumber}?`} onClose={() => setDisabling(null)}>
          <div className={pages.stack}>
            <p>יש לשולחן {booked(disabling)} הזמנות עתידיות. ההשבתה לא מבטלת אותן{mode.dataMode === 'live' ? '.' : ', וצריך להעביר אותן לשולחן אחר.'}</p>
            <div className={pages.equal}>
              <Button variant="secondary" onClick={() => setDisabling(null)}>
                להשאיר פעיל
              </Button>
              <Button variant="danger" onClick={() => void setActive(disabling, false)}>
                השבתה
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </main>
  )
}

function TableDialog({
  table,
  existing,
  onClose,
  onSaved,
}: {
  table: RestaurantTable | null
  existing: RestaurantTable[]
  onClose: () => void
  onSaved: () => void
}) {
  const { admin } = useServices()
  const nextNumber = Math.max(0, ...existing.map((item) => item.tableNumber)) + 1
  const [number, setNumber] = useState(String(table?.tableNumber ?? nextNumber))
  const [min, setMin] = useState(String(table?.minSeats ?? 2))
  const [max, setMax] = useState(String(table?.maxSeats ?? 4))
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const input = { tableNumber: Number(number), minSeats: Number(min), maxSeats: Number(max) }
    if (!Object.values(input).every((value) => Number.isInteger(value) && value >= 1)) {
      return setError('יש להזין מספרים שלמים וחיוביים')
    }
    if (input.minSeats > input.maxSeats || input.maxSeats > 20) {
      return setError('המינימום לא יכול לעלות על המקסימום, והמקסימום עד 20')
    }
    if (existing.some((item) => item.tableNumber === input.tableNumber && item.tableId !== table?.tableId)) {
      return setError('כבר קיים שולחן עם המספר הזה')
    }
    setPending(true)
    try {
      if (table) await admin.updateTable(table.tableId, { ...input, isActive: table.isActive })
      else await admin.createTable(input)
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught))
      setPending(false)
    }
  }

  return (
    <Dialog title={table ? `עריכת שולחן ${table.tableNumber}` : 'שולחן חדש'} onClose={onClose}>
      <form className={pages.form} onSubmit={onSubmit} noValidate>
        {error ? <Banner>{error}</Banner> : null}
        <TextField label="מספר שולחן" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} />
        <div className={pages.pair}>
          <TextField label="מינימום סועדים" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} />
          <TextField label="מקסימום סועדים" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        <div className={pages.equal}>
          <Button variant="secondary" onClick={onClose}>
            סגירה
          </Button>
          <Button type="submit" disabled={pending}>
            שמירה
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
