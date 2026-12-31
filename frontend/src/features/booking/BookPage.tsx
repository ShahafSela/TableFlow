// Implements: F-02, F-03 (contact details, automatic table assignment, 409 recovery)
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../app/useAuth'
import { useServices } from '../../app/useServices'
import { Button, ButtonLink } from '../../components/Button'
import { Banner, EmptyState } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { withSmallestTable } from '../../lib/assignTable'
import { formatShortDate, weekdayShort } from '../../lib/dates'
import { errorMessage } from '../../lib/errors'
import { nearbySlots } from '../../lib/nearbySlots'
import { generateTimeSlots } from '../../lib/slots'
import { useResource } from '../../lib/useResource'
import { isValidDate, isValidEmail, isValidGuestCount, isValidPhone, isValidTime } from '../../lib/validation'
import { ApiError } from '../../services/errors'
import { slotStarted } from './slotRules'
import pages from '../../styles/pages.module.css'

export function BookPage() {
  const { reservations, availability, restaurant, mode } = useServices()
  const { session } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const date = params.get('date') ?? ''
  const time = params.get('time') ?? ''
  const guests = Number(params.get('guests') ?? '0')

  const [name, setName] = useState('')
  const [email, setEmail] = useState(session?.email ?? '')
  const [phone, setPhone] = useState('')
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [alternatives, setAlternatives] = useState<string[] | null>(null)
  const profile = useResource(() => restaurant.getRestaurant(), 'restaurant')

  if (!isValidDate(date) || !isValidTime(time) || !isValidGuestCount(guests)) {
    return (
      <main className={pages.narrow}>
        <EmptyState
          title="חסרים פרטי הזמנה"
          body="בחרו תאריך, שעה ומספר סועדים כדי להמשיך."
          action={<ButtonLink to="/">לבחירת מועד</ButtonLink>}
        />
      </main>
    )
  }

  const nameError = touched && !name.trim() ? 'יש למלא שם מלא' : undefined
  const phoneError = touched && !isValidPhone(phone) ? 'יש למלא מספר טלפון תקין' : undefined
  const emailError = touched && email && !isValidEmail(email) ? 'כתובת אימייל לא תקינה' : undefined

  async function findAlternatives() {
    const requested = await availability.getAvailability({ date, time, guests })
    if (requested.alternatives?.length) {
      return requested.alternatives.map((item) => item.timeSlot).sort()
    }
    const slots = generateTimeSlots(await restaurant.getRestaurant())
    const checked = await Promise.all(
      nearbySlots(slots, time)
        .filter((slot) => !slotStarted(date, slot, new Date()))
        .map(async (slot) => {
        const result = await availability.getAvailability({ date, time: slot, guests })
        return result.availableTables.length > 0 ? slot : null
      }),
    )
    return checked.filter((slot): slot is string => slot !== null)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setTouched(true)
    if (!name.trim() || !isValidPhone(phone) || (email && !isValidEmail(email))) return

    setPending(true)
    setError(null)
    setAlternatives(null)
    try {
      const result = await withSmallestTable(availability, { date, time, guests }, (tableId) =>
        reservations.create({
          customerName: name.trim(),
          customerEmail: email.trim() || undefined,
          phone: phone.trim(),
          date,
          timeSlot: time,
          guests,
          tableId,
        }),
      )
      // The confirmation screen cannot re-read a live booking yet, so hand it over.
      navigate(`/reservations/${result.reservationId}/confirmed`, {
        replace: true,
        state: { date: result.date, timeSlot: result.timeSlot, guests: result.guests },
      })
    } catch (caught) {
      setError(errorMessage(caught))
      if (caught instanceof ApiError && caught.status === 409) {
        setAlternatives(await findAlternatives().catch(() => []))
      }
    } finally {
      setPending(false)
    }
  }

  const backQuery = new URLSearchParams({ date, guests: String(guests) })

  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>כמעט סיימנו</h1>
      <dl className={pages.facts}>
        <div>
          <dt>מסעדה</dt>
          <dd>{profile.data?.name ?? '\u2026'}</dd>
        </div>
        <div>
          <dt>תאריך</dt>
          <dd>
            יום {weekdayShort(date)} <bdi className={pages.num}>{formatShortDate(date)}</bdi>
          </dd>
        </div>
        <div>
          <dt>שעה</dt>
          <dd>
            <bdi className={pages.num}>{time}</bdi>
          </dd>
        </div>
        <div>
          <dt>סועדים</dt>
          <dd>{guests}</dd>
        </div>
      </dl>
      <ButtonLink to={`/?${backQuery}`} variant="ghost" small>
        שינוי מועד
      </ButtonLink>

      {error ? <Banner>{error}</Banner> : null}
      {alternatives ? (
        <div className={pages.stack}>
          <p className={pages.muted}>
            {alternatives.length ? 'שעות קרובות שעדיין פנויות:' : 'אין שעות קרובות פנויות באותו יום.'}
          </p>
          <div className={pages.row}>
            {alternatives.map((slot) => (
              <Button
                key={slot}
                variant="secondary"
                small
                onClick={() => {
                  setError(null)
                  setAlternatives(null)
                  navigate(`/book?${new URLSearchParams({ date, time: slot, guests: String(guests) })}`, {
                    replace: true,
                  })
                }}
              >
                <bdi className={pages.num}>{slot}</bdi>
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <form className={pages.form} onSubmit={onSubmit} noValidate>
        <TextField label="שם מלא" autoComplete="name" value={name} error={nameError} onChange={(e) => setName(e.target.value)} />
        <TextField label="טלפון" type="tel" dir="ltr" autoComplete="tel" value={phone} error={phoneError} onChange={(e) => setPhone(e.target.value)} />
        {mode.dataMode === 'mock' ? (
          <TextField label="אימייל" type="email" dir="ltr" autoComplete="email" value={email} error={emailError} onChange={(e) => setEmail(e.target.value)} />
        ) : (
          // The live API takes the address from the signed-in account and ignores this form.
          <p className={pages.muted}>
            אימייל לאישור: <bdi>{session?.email}</bdi>
          </p>
        )}
        {mode.dataMode === 'mock' ? (
          <p className={pages.muted}>אפשר לשנות או לבטל את ההזמנה בכל עת מ״ההזמנות שלי״.</p>
        ) : null}
        <Button type="submit" block disabled={pending}>
          {pending ? 'שומרים…' : 'אישור הזמנה'}
        </Button>
      </form>
    </main>
  )
}
