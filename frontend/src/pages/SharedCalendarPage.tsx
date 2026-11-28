import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import { Icon } from '../components/Icon'
import { Avatar, Button, Logo } from '../components/ui'
import { getSharedCalendar } from '../lib/api'
import type { Person } from '../lib/types'

type State =
  | { status: 'loading' }
  | { status: 'ready'; owner: Person }
  | { status: 'notfound' }
  | { status: 'error' }

export function SharedCalendarPage() {
  const { token } = useParams<{ token: string }>()
  const { status: authStatus, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [state, setState] = useState<State>(() =>
    token ? { status: 'loading' } : { status: 'notfound' },
  )
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!token) return
    let active = true
    getSharedCalendar(token)
      .then((calendar) => {
        if (!active) return
        setState(calendar ? { status: 'ready', owner: calendar.owner } : { status: 'notfound' })
      })
      .catch(() => {
        if (active) setState({ status: 'error' })
      })
    return () => {
      active = false
    }
  }, [token, revision])

  if (state.status === 'notfound') {
    return (
      <div className="auth-page">
        <div className="auth-card auth-card--center">
          <div className="auth-card__logo">
            <Logo />
          </div>
          <div className="auth-card__icon auth-card__icon--spaced">
            <Icon name="sun" size={26} />
          </div>
          <h1 className="auth-card__title">Calendar not found</h1>
          <p className="auth-card__copy">
            This private link may be incorrect or no longer available. Ask your friend for a new
            one.
          </p>
          <Button className="button--full" onClick={() => navigate('/')}>
            Back to FlexTime
          </Button>
        </div>
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="auth-page">
        <div className="auth-card auth-card--center">
          <div className="auth-card__logo">
            <Logo />
          </div>
          <h1 className="auth-card__title auth-card__title--spaced">Error on loading calendar.</h1>
          <p className="auth-card__copy">Try again in a moment.</p>
          <Button className="button--full" onClick={() => setRevision((value) => value + 1)}>
            Try again
          </Button>
        </div>
      </div>
    )
  }

  if (state.status === 'loading') {
    return (
      <div className="auth-page">
        <div className="spinner" role="status" aria-label="Loading calendar" />
      </div>
    )
  }

  const firstName = state.owner.name.split(' ')[0]
  const signedIn = authStatus === 'authenticated' && Boolean(user)

  return (
    <div className="auth-page">
      <div className="auth-card auth-card--center">
        <div className="auth-card__logo">
          <Logo />
        </div>
        <div className="auth-card__avatar">
          <Avatar name={state.owner.name} seed={state.owner.id} size="large" />
        </div>
        <h1 className="auth-card__title">Shared calendar</h1>
        <p className="auth-card__copy">
          {signedIn
            ? `${firstName} shared their calendar with you.`
            : `Sign in to view ${firstName}’s calendar.`}
        </p>
        <Button
          className="button--full"
          onClick={() => {
            if (signedIn) navigate('/calendars')
            else navigate('/signin', { state: { from: location.pathname } })
          }}
        >
          {signedIn ? `Open ${firstName}’s calendar` : 'Sign in to continue'}
        </Button>
      </div>
    </div>
  )
}
