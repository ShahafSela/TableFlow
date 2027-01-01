// Implements: F-07
import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './useAuth'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <p className="page muted">טוען...</p>
  }

  if (!session) {
    const next = `${location.pathname}${location.search}`
    // From the plain home page, let the login screen pick the landing page by role.
    return <Navigate to={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`} replace />
  }

  return children
}

export function ManagerRoute({ children }: { children: ReactNode }) {
  const { session, loading, isManager } = useAuth()
  const location = useLocation()

  if (loading) {
    return <p className="page muted">טוען...</p>
  }

  if (!session) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }

  if (!isManager) {
    return <Navigate to="/forbidden" replace />
  }

  return children
}
