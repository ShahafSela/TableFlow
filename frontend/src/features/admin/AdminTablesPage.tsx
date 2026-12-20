// Implements: F-09
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Banner, RetryBanner, Spinner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { useServices } from '../../app/useServices'
import type { RestaurantTable } from '../../services/types'

export function AdminTablesPage() {
  const { admin } = useServices()
  const [tables, setTables] = useState<RestaurantTable[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tableNumber, setTableNumber] = useState('7')
  const [minSeats, setMinSeats] = useState('2')
  const [maxSeats, setMaxSeats] = useState('4')

  const load = useCallback(async () => {
    try {
      setTables(await admin.listTables())
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }, [admin])

  useEffect(() => {
    void load()
  }, [load])

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    try {
      await admin.createTable({
        tableNumber: Number(tableNumber),
        minSeats: Number(minSeats),
        maxSeats: Number(maxSeats),
      })
      await load()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function toggle(table: RestaurantTable) {
    try {
      await admin.updateTable(table.tableId, { isActive: !table.isActive })
      await load()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <main className="page-wide">
      <h1 className="page-title">שולחנות</h1>
      {error ? <RetryBanner message={error} onRetry={() => void load()} /> : null}
      {!tables && !error ? <Spinner /> : null}
      <form className="card stack" onSubmit={onCreate}>
        <h2 className="section-title">הוספת שולחן</h2>
        <TextField label="מספר שולחן" value={tableNumber} onChange={(event) => setTableNumber(event.target.value)} />
        <TextField label="מינימום סועדים" value={minSeats} onChange={(event) => setMinSeats(event.target.value)} />
        <TextField label="מקסימום סועדים" value={maxSeats} onChange={(event) => setMaxSeats(event.target.value)} />
        <Button type="submit">הוספה</Button>
      </form>
      {error ? <Banner>{error}</Banner> : null}
      <div className="table-grid">
        {(tables ?? []).map((table) => (
          <article key={table.tableId} className="card stack">
            <div className="spread">
              <strong>שולחן {table.tableNumber}</strong>
              <span className="muted">{table.isActive ? 'פעיל' : 'מושבת'}</span>
            </div>
            <p className="muted">
              {table.minSeats}–{table.maxSeats} מקומות
            </p>
            <Button variant="secondary" type="button" onClick={() => void toggle(table)}>
              {table.isActive ? 'השבתה' : 'הפעלה'}
            </Button>
          </article>
        ))}
      </div>
    </main>
  )
}
