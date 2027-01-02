// Implements: F-06, F-07 (customer shell: brand, account entry, my reservations)
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Logo } from '../../components/Logo'
import { useAuth } from '../useAuth'
import styles from './CustomerLayout.module.css'

export function CustomerLayout() {
  const { session, isManager, signOut } = useAuth()

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.inner}>
          <Link to="/" className={styles.brand} aria-label="TableFlow — דף הבית">
            <Logo className={styles.logo} />
          </Link>
          <nav className={styles.nav} aria-label="ניווט ראשי">
            {isManager ? (
              <NavLink to="/admin" className={styles.link}>
                ניהול
              </NavLink>
            ) : null}
            <NavLink to="/reservations" className={styles.link}>
              ההזמנות שלי
            </NavLink>
            {session ? (
              <button type="button" className={styles.account} onClick={() => void signOut()}>
                יציאה
              </button>
            ) : (
              <NavLink to="/login" className={styles.account}>
                כניסה
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  )
}
