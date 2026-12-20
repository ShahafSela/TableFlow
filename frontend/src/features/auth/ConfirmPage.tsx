// Implements: F-07
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Banner } from '../../components/Feedback'
import { TextField } from '../../components/TextField'
import { errorMessage } from '../../lib/errors'
import { useAuth } from '../../app/useAuth'

export function ConfirmPage() {
  const { confirmSignUp } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await confirmSignUp({ email, code })
      navigate('/login')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="page">
      <h1 className="page-title">אימות אימייל</h1>
      <p className="muted">הזינו את הקוד שנשלח אליכם. במצב הדגמה הקוד הוא 123456.</p>
      {error ? <Banner>{error}</Banner> : null}
      <form className="stack" onSubmit={onSubmit}>
        <TextField
          label="אימייל"
          type="email"
          dir="ltr"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="קוד אימות"
          dir="ltr"
          inputMode="numeric"
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        <Button block disabled={pending} type="submit">
          {pending ? 'מאמתים...' : 'אימות'}
        </Button>
      </form>
    </main>
  )
}
