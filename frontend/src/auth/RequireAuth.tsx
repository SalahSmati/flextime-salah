import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Button, Logo } from '../components/ui'
import { useAuth } from './use-auth'

function AuthLoading() {
  return (
    <div className="auth-page">
      <div className="auth-page__loading">
        <Logo />
        <div
          role="status"
          aria-label="Checking your session"
          className="spinner spinner--spaced"
        />
      </div>
    </div>
  )
}

export function RootRedirect() {
  const { status, user } = useAuth()

  if (status === 'loading') return <AuthLoading />

  return (
    <Navigate
      to={status === 'authenticated' && user ? '/dashboard' : '/signin'}
      replace
    />
  )
}

/** Keeps /signin for guests only; signed-in users go straight to their dashboard. */
export function GuestOnly() {
  const { status } = useAuth()

  if (status === 'loading') return <AuthLoading />
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export function RequireAuth() {
  const { status, user, refresh } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <AuthLoading />
  }

  if (status === 'error') {
    return (
      <div className="auth-page">
        <div className="auth-card auth-card--center">
          <Logo />
          <h1 className="auth-card__title auth-card__title--spaced">Error on authentication</h1>
          <p className="auth-card__copy">Try again in a moment.</p>
          <Button variant="secondary" className="button--full" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      </div>
    )
  }

  if (status === 'unauthenticated' || !user) {
    return (
      <Navigate
        to="/signin"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  return <Outlet />
}
