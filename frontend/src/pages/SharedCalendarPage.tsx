import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import { Icon } from '../components/Icon'
import { Avatar, Button, Logo } from '../components/ui'
import { getSharedCalendar } from '../lib/api'
import { calendarSharePath, otherCalendarsPath } from '../lib/calendar-link'
import type { SharedCalendar } from '../lib/types'

type State =
  | { status: 'loading' }
  | { status: 'ready'; calendar: SharedCalendar }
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
        setState(calendar ? { status: 'ready', calendar } : { status: 'notfound' })
      })
      .catch(() => {
        if (active) setState({ status: 'error' })
      })
    return () => {
      active = false
    }
  }, [token, revision])

  const shareSlug = state.status === 'ready' ? state.calendar.shareSlug : undefined
  useEffect(() => {
    if (shareSlug && token && token !== shareSlug) {
      navigate(calendarSharePath(shareSlug), { replace: true })
    }
  }, [shareSlug, token, navigate])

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

  const owner = state.calendar.owner
  const firstName = owner.name.split(' ')[0]
  const signedIn = authStatus === 'authenticated' && Boolean(user)

  return (
    <div className="auth-page">
      <div className="auth-card auth-card--center">
        <div className="auth-card__logo">
          <Logo />
        </div>
        <div className="auth-card__avatar">
          <Avatar name={owner.name} seed={owner.id} size="large" />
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
            if (signedIn) navigate(otherCalendarsPath(owner.id))
            else navigate('/signin', { state: { from: location.pathname } })
          }}
        >
          {signedIn ? `Open ${firstName}’s calendar` : 'Sign in to continue'}
        </Button>
      </div>
    </div>
  )
}
