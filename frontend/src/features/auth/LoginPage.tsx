// Implements: F-07
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { isValidEmail } from '../../lib/validation'
import { useAuth } from '../../app/useAuth'

export function LoginPage() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isValidEmail(email) || !password) {
      setError('יש למלא אימייל וסיסמה תקינים')
      return
    }
    setPending(true)
    setError(null)
    try {
      const session = await signIn({ email, password })
      const next = params.get('next')
      if (next) {
        navigate(next)
        return
      }
      navigate(session.groups.includes('Managers') ? '/admin' : '/')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="page">
      <h1 className="page-title">כניסה</h1>
      <p className="muted">הזמנת שולחן וניהול המסעדה דורשים חשבון TableFlow.</p>
      {error ? <Banner>{error}</Banner> : null}
      <form className="stack" onSubmit={onSubmit}>
        <TextField
          label="אימייל"
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="סיסמה"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Button block disabled={pending} type="submit">
          {pending ? 'נכנסים...' : 'כניסה'}
        </Button>
      </form>
      <p className="muted">
        אין חשבון? <Link to="/signup">הרשמה</Link>
      </p>
      <p className="muted">מצב הדגמה: customer@tableflow.local או manager@tableflow.local / Password1</p>
    </main>
  )
}
