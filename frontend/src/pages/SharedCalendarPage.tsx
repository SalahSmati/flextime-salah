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
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6">
        <div className="w-full max-w-md rounded-xl border border-[#e4e5db] bg-white p-8 text-center">
          <div className="mx-auto w-fit">
            <Logo />
          </div>
          <div className="my-8 flex justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#edf0e3] text-[#71855a]">
              <Icon name="sun" size={26} />
            </span>
          </div>
          <h1 className="text-2xl font-semibold">Calendar not found</h1>
          <p className="my-5 text-sm leading-relaxed text-[#74786d]">
            This private link may be incorrect or no longer available. Ask your friend for a new
            one.
          </p>
          <Button className="w-full" onClick={() => navigate('/')}>
            Back to FlexTime
          </Button>
        </div>
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6">
        <div className="w-full max-w-md rounded-xl border border-[#e4e5db] bg-white p-8 text-center">
          <div className="mx-auto w-fit">
            <Logo />
          </div>
          <h1 className="mt-8 text-2xl font-semibold">Error on loading calendar. </h1>
          <p className="my-5 text-sm leading-relaxed text-[#74786d]">
            Try again in a moment.
          </p>
          <Button className="w-full" onClick={() => setRevision((value) => value + 1)}>
            Try again
          </Button>
        </div>
      </div>
    )
  }

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6">
        <div
          role="status"
          aria-label="Loading calendar"
          className="h-8 w-8 animate-spin rounded-full border-2 border-[#dce4d4] border-t-[#315747]"
        />
      </div>
    )
  }

  const firstName = state.owner.name.split(' ')[0]
  const signedIn = authStatus === 'authenticated' && Boolean(user)

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6">
      <div className="w-full max-w-md rounded-xl border border-[#e4e5db] bg-white p-8 text-center">
        <div className="mx-auto w-fit">
          <Logo />
        </div>
        <div className="my-8 flex justify-center">
          <Avatar name={state.owner.name} color={state.owner.color} size="large" />
        </div>
        <h1 className="text-2xl font-semibold">
          Good plans start with a little free time.
        </h1>
        <p className="my-5 text-sm leading-relaxed text-[#74786d]">
          {signedIn
            ? `${firstName} shared their calendar with you. Come see what’s possible.`
            : `Sign in to view ${firstName}’s calendar.`}
        </p>
        <Button
          className="w-full"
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
