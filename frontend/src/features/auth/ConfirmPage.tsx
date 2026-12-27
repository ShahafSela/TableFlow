// Implements: F-07 (Cognito email verification)
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../app/useAuth'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import pages from '../../styles/pages.module.css'
import { authPath, safeNext } from './next'

export function ConfirmPage() {
  const { confirmSignUp } = useAuth()
  const { mode } = useServices()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!/^\d{6}$/.test(code.trim())) return setError('הקוד מורכב מ־6 ספרות')
    setPending(true)
    setError(null)
    try {
      await confirmSignUp({ email, code: code.trim() })
      navigate(authPath('/login', { email, next: safeNext(params.get('next')) }), { state: { verified: true } })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>אימות אימייל</h1>
      <p className={pages.lead}>
        {mode.authMode === 'mock' ? 'מצב הדגמה: לא נשלח מייל. הקוד הוא 123456.' : 'הזינו את קוד האימות שנשלח אליכם.'}
      </p>
      {error ? <Banner>{error}</Banner> : null}
      <form className={pages.form} onSubmit={onSubmit} noValidate>
        <TextField label="אימייל" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="קוד אימות" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
        <Button type="submit" block disabled={pending}>
          {pending ? 'מאמתים…' : 'אימות'}
        </Button>
      </form>
    </main>
  )
}
