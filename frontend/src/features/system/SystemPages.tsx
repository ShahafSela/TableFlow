// Implements: F-07 (access denied and unknown routes)
import { ButtonLink } from '../../components/Button'
import pages from '../../styles/pages.module.css'

function SystemPage({ title, body }: { title: string; body: string }) {
  return (
    <main className={pages.narrow}>
      <h1 className={pages.title}>{title}</h1>
      <p className={pages.lead}>{body}</p>
      <ButtonLink to="/">חזרה לדף הבית</ButtonLink>
    </main>
  )
}

export function ForbiddenPage() {
  return <SystemPage title="אין הרשאה" body="המסך הזה מיועד לצוות המסעדה בלבד." />
}

export function NotFoundPage() {
  return <SystemPage title="הדף לא נמצא" body="ייתכן שהקישור שגוי או שההזמנה כבר לא קיימת." />
}
