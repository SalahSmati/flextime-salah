import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Button, Logo } from '../components/ui'
import { useAuth } from './use-auth'

function AuthLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center">
        <Logo />
        <div
          role="status"
          aria-label="Checking your session"
          className="mx-auto mt-10 h-8 w-8 animate-spin rounded-full border-2 border-[#dce4d4] border-t-[#315747]"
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

export function RequireAuth() {
  const { status, user, refresh } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <AuthLoading />
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-[#e0e3d7] bg-white p-8 text-center">
          <Logo />
          <h1 className="mt-8 text-2xl font-semibold">Error on authentication</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#73786b]">
            Try again in a moment.
          </p>
          <Button variant="secondary" className="mt-6 w-full" onClick={() => void refresh()}>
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
