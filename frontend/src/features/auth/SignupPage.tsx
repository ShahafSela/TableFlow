// Implements: F-07
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../app/useAuth'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { isValidEmail, passwordIssues } from '../../lib/validation'
import pages from '../../styles/pages.module.css'
import { authPath, safeNext } from './next'

export function SignupPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const next = safeNext(useSearchParams()[0].get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const issues = passwordIssues(password)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isValidEmail(email)) return setError('כתובת אימייל לא תקינה')
    if (issues.length > 0) return setError(`הסיסמה חייבת לכלול ${issues.join(', ')}`)
    setPending(true)
    setError(null)
    try {
      await signUp({ email: email.trim(), password })
      navigate(authPath('/confirm', { email: email.trim(), next }))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>הרשמה</h1>
      <p className={pages.lead}>חשבון אחד להזמנה, לשינוי ולביטול.</p>
      {error ? <Banner>{error}</Banner> : null}
      <form className={pages.form} onSubmit={onSubmit} noValidate>
        <TextField label="אימייל" type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          label="סיסמה"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          hint={password && issues.length === 0 ? 'הסיסמה תקינה' : '8 תווים לפחות, אות גדולה, אות קטנה וספרה'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" block disabled={pending}>
          {pending ? 'נרשמים…' : 'יצירת חשבון'}
        </Button>
      </form>
      <p className={pages.muted}>
        כבר רשומים?{' '}
        <Link className={pages.link} to={authPath('/login', { next })}>
          כניסה
        </Link>
      </p>
    </main>
  )
}
