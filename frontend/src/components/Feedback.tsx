import type { ReactNode } from 'react'
import { Button } from './Button'

export function Banner({
  tone = 'error',
  children,
}: {
  tone?: 'error' | 'info'
  children: ReactNode
}) {
  return <div className={`banner banner-${tone}`}>{children}</div>
}

export function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <p>{title}</p>
      {action}
    </div>
  )
}

export function Spinner({ label = 'טוען...' }: { label?: string }) {
  return <p className="muted">{label}</p>
}

export function RetryBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="stack">
      <Banner>{message}</Banner>
      <Button variant="secondary" type="button" onClick={onRetry}>
        נסו שוב
      </Button>
    </div>
  )
}
