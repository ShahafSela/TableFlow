// Implements: F-07 (authentication shell)
import { Link, Outlet } from 'react-router-dom'
import styles from './CustomerLayout.module.css'

export function AuthLayout() {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.inner}>
          <Link to="/" className={styles.brand}>
            TableFlow
          </Link>
        </div>
      </header>
      <Outlet />
    </div>
  )
}
