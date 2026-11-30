import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  token: 'c8d3f7a1b2',
  authStatus: 'authenticated',
  user: { id: 'visitor-1', name: 'Visitor One' } as { id: string; name: string } | null,
  navigate: vi.fn(),
  shared: {
    owner: { id: 'owner-1', name: 'John Smith' },
    shareSlug: 'john-smith-c8d3f7a1b2',
    shareToken: 'c8d3f7a1b2',
  },
}))

vi.mock('react-router-dom', () => ({
  useParams: () => ({ token: state.token }),
  useNavigate: () => state.navigate,
  useLocation: () => ({ pathname: `/calendar/${state.token}`, search: '', state: null }),
}))

vi.mock('../auth/use-auth', () => ({
  useAuth: () => ({ status: state.authStatus, user: state.user }),
}))

vi.mock('../lib/api', () => ({
  getSharedCalendar: vi.fn(async () => state.shared),
}))

import { SharedCalendarPage } from './SharedCalendarPage'

describe('SharedCalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.token = 'c8d3f7a1b2'
    state.authStatus = 'authenticated'
    state.user = { id: 'visitor-1', name: 'Visitor One' }
  })

  afterEach(cleanup)

  it('canonicalizes the URL with the owner name and opens the owner on Other calendars', async () => {
    const user = userEvent.setup()
    render(<SharedCalendarPage />)

    await waitFor(() => {
      expect(state.navigate).toHaveBeenCalledWith('/calendar/john-smith-c8d3f7a1b2', {
        replace: true,
      })
    })

    await user.click(screen.getByRole('button', { name: 'Open John’s calendar' }))
    expect(state.navigate).toHaveBeenCalledWith('/othercalendars?owner=owner-1')
  })

  it('keeps a named link as-is and sends guests to sign in', async () => {
    const user = userEvent.setup()
    state.token = 'john-smith-c8d3f7a1b2'
    state.authStatus = 'unauthenticated'
    state.user = null
    render(<SharedCalendarPage />)

    await screen.findByRole('button', { name: 'Sign in to continue' })
    expect(state.navigate).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Sign in to continue' }))
    expect(state.navigate).toHaveBeenCalledWith('/signin', {
      state: { from: '/calendar/john-smith-c8d3f7a1b2' },
    })
  })
})
