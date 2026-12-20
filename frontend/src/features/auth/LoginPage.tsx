// Implements: F-07
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../app/useAuth'
import { useServices } from '../../app/useServices'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { isValidEmail } from '../../lib/validation'
import { ApiError } from '../../services/errors'
import pages from '../../styles/pages.module.css'
import { authPath, safeNext } from './next'

export function LoginPage() {
  const { signIn } = useAuth()
  const { mode } = useServices()
  const navigate = useNavigate()
  const verified = (useLocation().state as { verified?: boolean } | null)?.verified
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [rejected, setRejected] = useState(false)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isValidEmail(email) || !password) {
      setError('יש למלא אימייל וסיסמה תקינים')
      return
    }
    setPending(true)
    setError(null)
    setRejected(false)
    try {
      const session = await signIn({ email: email.trim(), password })
      navigate(next ?? (session.groups.includes('Managers') ? '/admin' : '/'), { replace: true })
    } catch (caught) {
      // A 401 here means the credentials were refused, not that a session expired.
      const refused = caught instanceof ApiError && caught.status === 401
      setRejected(refused)
      if (!refused) setError(errorMessage(caught))
      else setError(mode.authMode === 'mock' ? caught.message : 'ההתחברות נכשלה. בדקו את האימייל והסיסמה.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>כניסה</h1>
      <p className={pages.lead}>{next?.startsWith('/book') ? 'נשאר רק להתחבר כדי לשמור את השולחן.' : 'לניהול ההזמנות שלכם.'}</p>
      {verified ? <Banner tone="info">האימייל אומת. אפשר להתחבר.</Banner> : null}
      {error ? <Banner>{error}</Banner> : null}
      <form className={pages.form} onSubmit={onSubmit} noValidate>
        <TextField label="אימייל" type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="סיסמה" type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" block disabled={pending}>
          {pending ? 'נכנסים…' : 'כניסה'}
        </Button>
      </form>
      {rejected ? (
        <p className={pages.muted}>
          עדיין לא אימתתם את האימייל?{' '}
          <Link className={pages.link} to={authPath('/confirm', { email: email.trim(), next })}>
            לאימות
          </Link>
        </p>
      ) : null}
      <p className={pages.muted}>
        אין חשבון?{' '}
        <Link className={pages.link} to={authPath('/signup', { next })}>
          הרשמה
        </Link>
      </p>
      {mode.authMode === 'mock' ? (
        <p className={pages.muted}>
          מצב הדגמה: <bdi>customer@tableflow.local</bdi> או <bdi>manager@tableflow.local</bdi>, סיסמה <bdi>Password1</bdi>
        </p>
      ) : null}
    </main>
  )
}
