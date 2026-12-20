// Implements: F-07
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { isValidEmail, passwordIssues } from '../../lib/validation'
import { useAuth } from '../../app/useAuth'

export function SignupPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const issues = passwordIssues(password)
    if (!isValidEmail(email) || issues.length > 0) {
      setError(issues.length > 0 ? `הסיסמה חייבת לכלול ${issues.join(', ')}` : 'אימייל לא תקין')
      return
    }
    setPending(true)
    setError(null)
    try {
      await signUp({ email, password })
      navigate(`/confirm?email=${encodeURIComponent(email)}`)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="page">
      <h1 className="page-title">הרשמה</h1>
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
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Button block disabled={pending} type="submit">
          {pending ? 'נרשמים...' : 'יצירת חשבון'}
        </Button>
      </form>
      <p className="muted">
        כבר רשומים? <Link to="/login">כניסה</Link>
      </p>
    </main>
  )
}
