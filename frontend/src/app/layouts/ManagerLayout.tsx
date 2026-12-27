// Implements: F-07, F-08, F-09, F-10 (manager shell and navigation)
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Banner } from '../../components/Feedback'
import { useResource } from '../../lib/useResource'
import { useAuth } from '../useAuth'
import { useServices } from '../useServices'
import styles from './ManagerLayout.module.css'

const NAV = [
  { to: '/admin', label: 'סקירה', end: true },
  { to: '/admin/reservations', label: 'הזמנות', end: false },
  { to: '/admin/tables', label: 'שולחנות', end: false },
  { to: '/admin/settings', label: 'שעות פעילות', end: false },
]

export function ManagerLayout() {
  const { session, signOut } = useAuth()
  const { restaurant, mode } = useServices()
  const profile = useResource(() => restaurant.getRestaurant(), 'restaurant')

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brandBlock}>
          <Link to="/admin" className={styles.brand}>
            TableFlow
          </Link>
          <p className={styles.venue}>{profile.data?.name ?? '\u00a0'}</p>
        </div>
        <nav className={styles.nav} aria-label="ניווט ניהול">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={styles.navLink}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.footer}>
          <Link to="/" className={styles.footerLink}>
            לאתר ההזמנות
          </Link>
          <p className={styles.user} title={session?.email}>
            {session?.email}
          </p>
          <button type="button" className={styles.signOut} onClick={() => void signOut()}>
            יציאה
          </button>
        </div>
      </aside>
      <div className={styles.main}>
        {mode.dataMode === 'live' ? (
          <Banner tone="info">נתוני הדגמה: ההזמנות, השולחנות ושעות הפעילות כאן אינם מחוברים לשרת.</Banner>
        ) : null}
        <Outlet />
      </div>
    </div>
  )
}
