import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../useAuth'

export function CustomerLayout() {
  const { session, isManager, signOut } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="app-shell">
      <header className="spread" style={{ padding: '16px 20px 0', width: 'min(100%, 430px)', margin: '0 auto' }}>
        <NavLink to="/" className="brand">
          TableFlow
        </NavLink>
        <nav className="desktop-nav row">
          <NavLink to="/">בית</NavLink>
          <NavLink to="/reservations">ההזמנות שלי</NavLink>
          {isManager ? <NavLink to="/admin">ניהול</NavLink> : null}
          {session ? (
            <button className="btn-ghost" type="button" onClick={() => signOut()}>
              יציאה
            </button>
          ) : (
            <NavLink to="/login">כניסה</NavLink>
          )}
        </nav>
      </header>
      <Outlet />
      <nav className="tabs" aria-label="ניווט ראשי">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
          בית
        </NavLink>
        <NavLink to="/reservations" className={({ isActive }) => (isActive ? 'active' : '')}>
          ההזמנות שלי
        </NavLink>
        {isManager ? (
          <NavLink to="/admin" className={({ isActive }) => (isActive ? 'active' : '')}>
            ניהול
          </NavLink>
        ) : session ? (
          <button type="button" onClick={() => signOut()}>
            יציאה
          </button>
        ) : (
          <button type="button" onClick={() => navigate('/login')}>
            כניסה
          </button>
        )}
      </nav>
    </div>
  )
}
