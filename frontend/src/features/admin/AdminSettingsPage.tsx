// Implements: F-09
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Banner, RetryBanner, Spinner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { isValidTime } from '../../lib/validation'
import { useServices } from '../../app/useServices'

export function AdminSettingsPage() {
  const { restaurant, admin } = useServices()
  const [name, setName] = useState('')
  const [openHour, setOpenHour] = useState('12:00')
  const [closeHour, setCloseHour] = useState('23:00')
  const [duration, setDuration] = useState('90')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const profile = await restaurant.getRestaurant()
      setName(profile.name)
      setOpenHour(profile.openHour)
      setCloseHour(profile.closeHour)
      setDuration(String(profile.slotDurationMinutes))
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }, [restaurant])

  useEffect(() => {
    void load()
  }, [load])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isValidTime(openHour) || !isValidTime(closeHour) || Number(duration) <= 0) {
      setError('יש למלא שעות תקינות ומשך ישיבה חיובי')
      return
    }
    setError(null)
    setSaved(false)
    try {
      await admin.updateRestaurant({
        name,
        openHour,
        closeHour,
        slotDurationMinutes: Number(duration),
      })
      setSaved(true)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  if (loading) {
    return (
      <main className="page-wide">
        <Spinner />
      </main>
    )
  }

  return (
    <main className="page-wide">
      <h1 className="page-title">שעות פעילות</h1>
      {error ? <RetryBanner message={error} onRetry={() => void load()} /> : null}
      {saved ? <Banner tone="info">ההגדרות נשמרו</Banner> : null}
      <form className="card stack" onSubmit={onSubmit}>
        <TextField label="שם המסעדה" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField label="שעת פתיחה" dir="ltr" value={openHour} onChange={(event) => setOpenHour(event.target.value)} />
        <TextField label="שעת סגירה" dir="ltr" value={closeHour} onChange={(event) => setCloseHour(event.target.value)} />
        <TextField
          label="משך ישיבה בדקות"
          value={duration}
          onChange={(event) => setDuration(event.target.value)}
        />
        <Button type="submit">שמירה</Button>
      </form>
    </main>
  )
}
