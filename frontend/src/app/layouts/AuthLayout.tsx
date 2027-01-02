// Implements: F-07 (authentication shell: form beside an illustrated welcome panel)
import { Link, Outlet } from 'react-router-dom'
import { Logo } from '../../components/Logo'
import { PlateArt } from '../../features/restaurant/PlateArt'
import styles from './AuthLayout.module.css'

export function AuthLayout() {
  return (
    <div className={styles.shell}>
      <div className={styles.side}>
        <header className={styles.header}>
          <Link to="/" className={styles.brand}>
            <Logo className={styles.logo} />
          </Link>
        </header>
        <div className={styles.form}>
          <Outlet />
        </div>
      </div>
      <aside className={styles.welcome}>
        <PlateArt className={styles.art} />
        <div className={styles.words}>
          <Logo onDark className={styles.panelLogo} />
          <p className={styles.headline}>השולחן שלכם מחכה</p>
          <p className={styles.sub}>בוחרים מסעדה, שעה ומספר סועדים, והמקום שמור.</p>
        </div>
      </aside>
    </div>
  )
}
