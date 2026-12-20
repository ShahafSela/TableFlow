import { Link } from 'react-router-dom'
import { Button } from '../../components/Button'

export function ForbiddenPage() {
  return (
    <main className="page">
      <h1 className="page-title">אין הרשאה</h1>
      <p className="muted">המסך הזה מיועד לצוות המסעדה בלבד.</p>
      <Link to="/">
        <Button>חזרה לדף הבית</Button>
      </Link>
    </main>
  )
}

export function NotFoundPage() {
  return (
    <main className="page">
      <h1 className="page-title">הדף לא נמצא</h1>
      <Link to="/">
        <Button>חזרה לדף הבית</Button>
      </Link>
    </main>
  )
}
