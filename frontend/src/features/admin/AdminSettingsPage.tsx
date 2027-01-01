// Implements: F-09 (operating hours and seating duration, with a preview of bookable times)
import { useState, type FormEvent } from 'react'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Banner, Loading, RetryBanner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { generateTimeSlots } from '../../lib/slots'
import { useResource } from '../../lib/useResource'
import { isValidTime } from '../../lib/validation'
import type { Restaurant } from '../../services/types'
import pages from '../../styles/pages.module.css'

export function AdminSettingsPage() {
  const { restaurant } = useServices()
  const resource = useResource(() => restaurant.getRestaurant(), 'settings')

  return (
    <main className={pages.wide}>
      <h1 className={pages.title}>שעות פעילות</h1>
      {resource.error ? <RetryBanner message={resource.error} onRetry={resource.reload} /> : null}
      {resource.data ? <SettingsForm initial={resource.data} /> : resource.error ? null : <Loading />}
    </main>
  )
}

function SettingsForm({ initial }: { initial: Restaurant }) {
  const { admin } = useServices()
  const [name, setName] = useState(initial.name)
  const [openHour, setOpenHour] = useState(initial.openHour)
  const [closeHour, setCloseHour] = useState(initial.closeHour)
  const [duration, setDuration] = useState(String(initial.slotDurationMinutes))
  const [reminder, setReminder] = useState(String(initial.reminderHoursBefore ?? 3))
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)

  const minutes = Number(duration)
  const validTimes = isValidTime(openHour) && isValidTime(closeHour) && Number.isInteger(minutes) && minutes >= 15
  const slots = validTimes ? generateTimeSlots({ openHour, closeHour, slotDurationMinutes: minutes }) : []

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    if (!name.trim() || slots.length === 0) {
      setError('יש למלא שם, ושעות שמאפשרות לפחות משמרת אחת של 15 דקות ומעלה')
      return
    }
    const reminderHours = Number(reminder)
    if (!Number.isInteger(reminderHours) || reminderHours < 1 || reminderHours > 72) {
      setError('התזכורת נשלחת בין שעה ל־72 שעות לפני ההזמנה')
      return
    }
    setError(null)
    setPending(true)
    try {
      await admin.updateRestaurant({ name: name.trim(), openHour, closeHour, slotDurationMinutes: minutes, reminderHoursBefore: reminderHours })
      setSaved(true)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  const edit = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setSaved(false)
  }

  return (
    <form className={pages.card} onSubmit={onSubmit} noValidate style={{ maxWidth: 560 }}>
      {error ? <Banner>{error}</Banner> : null}
      {saved ? <Banner tone="info">ההגדרות נשמרו</Banner> : null}
      <TextField label="שם המסעדה" value={name} onChange={(e) => edit(setName)(e.target.value)} />
      <div className={pages.pair}>
        <TextField label="שעת פתיחה" type="time" value={openHour} onChange={(e) => edit(setOpenHour)(e.target.value)} />
        <TextField label="שעת סגירה" type="time" value={closeHour} onChange={(e) => edit(setCloseHour)(e.target.value)} />
      </div>
      <TextField
        label="משך ישיבה בדקות"
        inputMode="numeric"
        hint="השולחן נשמר ללקוח למשך הזמן הזה. הזמנות קיימות לא זזות."
        value={duration}
        onChange={(e) => edit(setDuration)(e.target.value)}
      />
      <TextField
        label="תזכורת במייל, שעות לפני"
        inputMode="numeric"
        value={reminder}
        onChange={(e) => edit(setReminder)(e.target.value)}
      />
      <h2 className={pages.section}>שעות שיוצעו ללקוחות</h2>
      <div className={pages.chips}>
        {slots.length === 0 ? <span className={pages.muted}>אין משמרות בהגדרות האלה</span> : null}
        {slots.map((slot) => (
          <bdi key={slot} className={`${pages.chip} ${pages.num}`}>
            {slot}
          </bdi>
        ))}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? 'שומרים…' : 'שמירה'}
        </Button>
      </div>
    </form>
  )
}
