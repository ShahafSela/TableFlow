// Implements: F-07 (reset a forgotten password with an emailed code)
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../app/useAuth'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { isValidEmail, passwordIssues } from '../../lib/validation'
import pages from '../../styles/pages.module.css'
import { authPath, safeNext } from './next'

export function ForgotPasswordPage() {
  const { requestPasswordReset, resetPassword } = useAuth()
  const { mode } = useServices()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [sent, setSent] = useState(false)
  const [resent, setResent] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const address = email.trim()
  const issues = passwordIssues(password)

  async function run(action: () => Promise<void>) {
    setPending(true)
    setError(null)
    setResent(false)
    try {
      await action()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  function onRequest(event: FormEvent) {
    event.preventDefault()
    if (!isValidEmail(address)) return setError('כתובת אימייל לא תקינה')
    void run(async () => {
      await requestPasswordReset(address)
      setSent(true)
    })
  }

  function onReset(event: FormEvent) {
    event.preventDefault()
    if (!/^\d{6}$/.test(code.trim())) return setError('הקוד מורכב מ־6 ספרות')
    if (issues.length > 0) return setError(`הסיסמה חייבת לכלול ${issues.join(', ')}`)
    void run(async () => {
      await resetPassword({ email: address, code: code.trim(), password })
      navigate(authPath('/login', { email: address, next }), { replace: true, state: { passwordReset: true } })
    })
  }

  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>{sent ? 'סיסמה חדשה' : 'שכחתם סיסמה?'}</h1>
      <p className={pages.lead}>
        {!sent ? (
          'הזינו את האימייל שלכם ונשלח אליו קוד לאיפוס הסיסמה.'
        ) : mode.authMode === 'mock' ? (
          'מצב הדגמה: לא נשלח מייל. הקוד הוא 123456.'
        ) : (
          <>
            אם יש חשבון עם הכתובת <bdi>{address}</bdi>, נשלח אליה קוד. כדאי לבדוק גם בספאם.
          </>
        )}
      </p>
      {error ? <Banner>{error}</Banner> : null}
      {resent ? <Banner tone="info">ביקשנו קוד חדש. הקוד הקודם כבר לא תקף.</Banner> : null}
      {sent ? (
        <form key="reset" className={pages.form} onSubmit={onReset} noValidate>
          <TextField label="קוד אימות" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          <TextField
            label="סיסמה חדשה"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            hint={password && issues.length === 0 ? 'הסיסמה תקינה' : '8 תווים לפחות, אות גדולה, אות קטנה וספרה'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" block disabled={pending}>
            {pending ? 'שומרים…' : 'שמירת הסיסמה'}
          </Button>
          <div className={pages.between}>
            <Button
              variant="ghost"
              small
              disabled={pending}
              onClick={() =>
                void run(async () => {
                  await requestPasswordReset(address)
                  setResent(true)
                })
              }
            >
              שליחת קוד חדש
            </Button>
            <Button
              variant="ghost"
              small
              disabled={pending}
              onClick={() => {
                setSent(false)
                setError(null)
                setResent(false)
              }}
            >
              שינוי אימייל
            </Button>
          </div>
        </form>
      ) : (
        <form key="request" className={pages.form} onSubmit={onRequest} noValidate>
          <TextField label="אימייל" type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" block disabled={pending}>
            {pending ? 'שולחים…' : 'שליחת קוד'}
          </Button>
        </form>
      )}
      <p className={pages.muted}>
        נזכרתם?{' '}
        <Link className={pages.link} to={authPath('/login', { email: address, next })}>
          חזרה לכניסה
        </Link>
      </p>
    </main>
  )
}
