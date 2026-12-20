// Implements: F-03
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { formatLongDate, partyLabel } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { isValidEmail, isValidPhone } from '../../lib/validation'
import { useAuth } from '../../app/useAuth'
import { useServices } from '../../app/useServices'
import { ApiError } from '../../services/errors'

export function BookPage() {
  const { reservations } = useServices()
  const { session } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const draft = useMemo(
    () => ({
      date: params.get('date') ?? '',
      time: params.get('time') ?? '',
      guests: Number(params.get('guests') ?? '0'),
      tableId: params.get('tableId') ?? '',
    }),
    [params],
  )
  const [name, setName] = useState('')
  const [email, setEmail] = useState(session?.email ?? '')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !isValidPhone(phone) || (email && !isValidEmail(email))) {
      setError('יש למלא שם מלא וטלפון תקין')
      return
    }
    if (!draft.date || !draft.time || !draft.tableId || draft.guests < 1) {
      setError('חסרים פרטי הזמנה. חזרו לבחירת שולחן.')
      return
    }

    setPending(true)
    setError(null)
    try {
      const result = await reservations.create({
        customerName: name.trim(),
        customerEmail: email.trim() || undefined,
        phone: phone.trim(),
        date: draft.date,
        timeSlot: draft.time,
        guests: draft.guests,
        tableId: draft.tableId,
      })
      navigate(`/reservations/${result.reservationId}/confirmed`)
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        setError(errorMessage(caught))
      } else {
        setError(errorMessage(caught))
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="page">
      <h1 className="page-title">כמעט סיימנו</h1>
      <div className="card stack">
        <strong>{formatLongDate(draft.date)}</strong>
        <span className="muted">
          <span className="ltr">{draft.time}</span> · {partyLabel(draft.guests)} · שולחן {draft.tableId}
        </span>
      </div>
      {error ? <Banner>{error}</Banner> : null}
      {error?.includes('נתפס') ? (
        <Button variant="secondary" type="button" onClick={() => navigate('/')}>
          חזרה לבחירת שולחן
        </Button>
      ) : null}
      <form className="stack" onSubmit={onSubmit}>
        <TextField label="שם מלא" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField
          label="אימייל"
          type="email"
          dir="ltr"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="טלפון"
          type="tel"
          dir="ltr"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
        <p className="muted">לאחר האישור אפשר לנהל את ההזמנה מאזור ההזמנות שלי.</p>
        <Button block disabled={pending} type="submit">
          {pending ? 'שומרים...' : 'אישור הזמנה'}
        </Button>
      </form>
    </main>
  )
}
