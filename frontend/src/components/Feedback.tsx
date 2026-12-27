// Implements: F-01, F-02, F-06, F-08, F-09 (empty, loading and error states)
import type { ReactNode } from 'react'
import { Button } from './Button'
import styles from './ui.module.css'

export function Banner({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  return (
    <p className={`${styles.banner} ${styles[tone]}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </p>
  )
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className={styles.empty}>
      <p className={styles.emptyTitle}>{title}</p>
      {body ? <p className={styles.emptyBody}>{body}</p> : null}
      {action}
    </div>
  )
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className={styles.skeleton} role="status" aria-label="טוען">
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} />
      ))}
    </div>
  )
}

export function RetryBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={styles.retry}>
      <Banner>{message}</Banner>
      <Button variant="secondary" small onClick={onRetry}>
        נסו שוב
      </Button>
    </div>
  )
}
