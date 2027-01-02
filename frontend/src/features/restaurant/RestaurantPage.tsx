// Implements: F-01, F-02 (restaurant details, availability search, automatic table assignment)
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useServices } from '../../app/useServices'
import { restaurantCopy } from '../../content/restaurant'
import { addDays, formatLongDate, partyLabel, todayIso } from '../../lib/dates'
import { generateTimeSlots } from '../../lib/slots'
import { useResource } from '../../lib/useResource'
import { ClosingNote } from '../booking/ClosingNote'
import { DayStrip, GuestStepper, SlotGrid, type SlotState } from '../booking/pickers'
import { DAY_COUNT, slotStarted } from '../booking/slotRules'
import { useDayAvailability } from '../booking/useDayAvailability'
import { RestaurantArt } from './RestaurantArt'
import styles from './RestaurantPage.module.css'

export function RestaurantPage() {
  // Remount on a switch so hours, slots and the chosen time start fresh.
  const { restaurantId = '' } = useParams()
  return <RestaurantBooking key={restaurantId} restaurantId={restaurantId} />
}

function RestaurantBooking({ restaurantId }: { restaurantId: string }) {
  const { restaurant } = useServices()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [now] = useState(() => new Date())
  // The details screen links back with the previous choice so it isn't lost.
  const [guests, setGuests] = useState(() =>
    Math.min(restaurantCopy.maxOnlineGuests, Math.max(1, Number(params.get('guests')) || 2)),
  )
  const [date, setDate] = useState(() => {
    const wanted = params.get('date') ?? ''
    const today = todayIso()
    return wanted >= today && wanted < addDays(today, DAY_COUNT) ? wanted : today
  })
  const [time, setTime] = useState<string | null>(null)

  const profile = useResource(() => restaurant.getRestaurant(restaurantId), 'restaurant')
  const slots = useMemo(() => (profile.data ? generateTimeSlots(profile.data) : []), [profile.data])

  const day = useDayAvailability(date, guests, slots, undefined, restaurantId)
  // The presentation copy describes the original restaurant only.
  const copy = restaurantId === 'MAIN' ? restaurantCopy : null

  function stateOf(slot: string): SlotState {
    if (slotStarted(date, slot, now)) return 'past'
    return day.open[slot] ? 'open' : 'full'
  }

  const openSlots = day.ready ? slots.filter((slot) => stateOf(slot) === 'open') : []
  const allPast = slots.every((slot) => stateOf(slot) === 'past')
  const canContinue = time !== null && openSlots.includes(time)
  const nextIso = addDays(date, 1)
  const hasNextDay = nextIso < addDays(todayIso(), DAY_COUNT)

  function changeGuests(next: number) {
    setGuests(next)
    setTime(null)
  }

  function pickDate(iso: string) {
    setDate(iso)
    setTime(null)
  }

  function continueBooking() {
    if (!time || !canContinue) return
    const params = new URLSearchParams({ restaurant: restaurantId, date, time, guests: String(guests) })
    navigate(`/book?${params.toString()}`)
  }

  if (profile.error && !profile.data) {
    return (
      <main className={styles.page}>
        <Link to="/" className={styles.back}>
          כל המסעדות
        </Link>
        <div className={styles.notice} role="alert">
          <p className={styles.noticeTitle}>לא הצלחנו לטעון את פרטי המסעדה</p>
          <p className={styles.noticeBody}>{profile.error}</p>
          <button type="button" className={styles.textButton} onClick={profile.reload}>
            נסו שוב
          </button>
        </div>
      </main>
    )
  }

  const info = profile.data
  const summary = time ? [formatLongDate(date), time, partyLabel(guests)].join(' · ') : null

  return (
    <main className={styles.page}>
      <div className={styles.layout}>
        <section className={styles.about} aria-labelledby="restaurant-name">
          <Link to="/" className={styles.back}>
            כל המסעדות
          </Link>
          <RestaurantArt restaurantId={restaurantId} className={styles.hero} />
          {info ? (
            <>
              {copy ? (
                <p className={styles.eyebrow}>
                  {copy.cuisine} · {copy.city}
                </p>
              ) : null}
              <h1 id="restaurant-name" className={styles.name}>
                {info.name}
              </h1>
              {copy ? <p className={styles.description}>{copy.description}</p> : null}
              <dl className={styles.facts}>
                {copy ? (
                  <div className={styles.fact}>
                    <dt>
                      <PinIcon />
                      <span className={styles.visuallyHidden}>כתובת</span>
                    </dt>
                    <dd>{copy.address}</dd>
                  </div>
                ) : null}
                <div className={styles.fact}>
                  <dt>
                    <ClockIcon />
                    <span className={styles.visuallyHidden}>שעות פעילות</span>
                  </dt>
                  <dd>
                    פתוח כל יום{' '}
                    <bdi className={styles.num}>
                      {info.openHour}–{info.closeHour}
                    </bdi>
                  </dd>
                </div>
                <div className={styles.fact}>
                  <dt>
                    <SeatIcon />
                    <span className={styles.visuallyHidden}>משך ישיבה</span>
                  </dt>
                  <dd>ישיבה של {info.slotDurationMinutes} דקות</dd>
                </div>
              </dl>
            </>
          ) : (
            <div className={styles.aboutSkeleton} aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          )}
        </section>

        <section className={styles.booking} aria-labelledby="booking-title" aria-busy={day.loading}>
          <h2 id="booking-title" className={styles.sectionTitle}>
            הזמנת שולחן
          </h2>

          <GuestStepper value={guests} max={restaurantCopy.maxOnlineGuests} onChange={changeGuests} />
          <DayStrip value={date} onChange={pickDate} />

          <div className={styles.block}>
            <SlotGrid date={date} slots={slots} value={time} stateOf={stateOf} ready={day.ready} onChange={setTime} />
            <ClosingNote time={time} profile={profile.data} />
            {day.error ? (
              <p className={styles.inlineError} role="alert">
                {day.error}{' '}
                <button type="button" className={styles.textButton} onClick={day.reload}>
                  נסו שוב
                </button>
              </p>
            ) : day.ready && openSlots.length === 0 ? (
              <div className={styles.emptyDay}>
                {allPast ? null : <p>אין שולחנות פנויים ל{partyLabel(guests)} ביום הזה.</p>}
                {hasNextDay ? (
                  <button type="button" className={styles.textButton} onClick={() => pickDate(nextIso)}>
                    לבדוק את {formatLongDate(nextIso)}
                  </button>
                ) : null}
              </div>
            ) : (
              <p className={styles.hint}>שעות מחוקות תפוסות. הזמינות מתעדכנת בזמן אמת.</p>
            )}
          </div>

          <div className={styles.cta}>
            <p className={styles.ctaSummary} aria-live="polite">
              {summary ?? 'בחרו תאריך ושעה כדי להמשיך'}
            </p>
            <button
              type="button"
              className={styles.primary}
              disabled={!canContinue}
              onClick={continueBooking}
            >
              {time ? 'המשך לפרטי ההזמנה' : 'בחרו שעה'}
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}

function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" strokeLinecap="round" />
    </svg>
  )
}

function SeatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 8 4.5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 4.5-8 8.5s8 3.5 8 8.5" strokeLinecap="round" />
    </svg>
  )
}
