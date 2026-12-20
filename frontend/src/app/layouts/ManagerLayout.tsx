import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../useAuth'

export function ManagerLayout() {
  const { signOut } = useAuth()

  return (
    <div className="manager-shell">
      <aside className="manager-nav" aria-label="ניווט ניהול">
        <NavLink to="/" className="brand">
          TableFlow
        </NavLink>
        <NavLink to="/admin" end className={({ isActive }) => (isActive ? 'active' : '')}>
          סקירה
        </NavLink>
        <NavLink to="/admin/reservations" className={({ isActive }) => (isActive ? 'active' : '')}>
          הזמנות
        </NavLink>
        <NavLink to="/admin/tables" className={({ isActive }) => (isActive ? 'active' : '')}>
          שולחנות
        </NavLink>
        <NavLink to="/admin/settings" className={({ isActive }) => (isActive ? 'active' : '')}>
          שעות פעילות
        </NavLink>
        <button className="btn-ghost" type="button" onClick={() => signOut()}>
          יציאה
        </button>
      </aside>
      <Outlet />
    </div>
  )
}
