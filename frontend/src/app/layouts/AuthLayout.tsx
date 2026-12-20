import { Link, Outlet } from 'react-router-dom'

export function AuthLayout() {
  return (
    <div className="app-shell">
      <header style={{ padding: '16px 20px 0', width: 'min(100%, 430px)', margin: '0 auto' }}>
        <Link to="/" className="brand">
          TableFlow
        </Link>
      </header>
      <Outlet />
    </div>
  )
}
