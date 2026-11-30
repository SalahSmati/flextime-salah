import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatSlotTime, getDateParts, shiftDateKey, todayKey } from '../lib/date-format'
import type { Activity, CalendarSummary, NamedUser, SlotSummary } from '../lib/types'

const state = vi.hoisted(() => ({
  listResult: vi.fn(),
  slotsResult: vi.fn(),
  showToast: vi.fn(),
  addInterest: vi.fn(),
  removeInterest: vi.fn(),
  mobileMatches: false,
  actions: {
    createSlot: vi.fn(),
    editSlot: vi.fn(),
    cancelSlot: vi.fn(),
    addActivity: vi.fn(),
    editActivity: vi.fn(),
    setActivityStatus: vi.fn(),
    toggleInterest: vi.fn(),
    updateAccess: vi.fn(),
  },
}))

vi.mock('react-router-dom', () => ({
  useOutletContext: () => ({ showToast: state.showToast, openNewSlot: vi.fn() }),
  Link: ({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

vi.mock('../auth/use-auth', () => ({
  useAuth: () => ({ status: 'authenticated', user: { id: 'me', name: 'Me User' } }),
}))

vi.mock('../lib/use-api-list', () => ({
  useApiList: () => state.listResult(),
}))

vi.mock('../lib/dashboard-queries', () => ({
  useSlots: () => state.slotsResult(),
  useDashboardActions: () => state.actions,
  useInterestedUsers: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
}))

vi.mock('../lib/api', () => ({
  getAccessibleCalendars: vi.fn(),
  addInterest: state.addInterest,
  removeInterest: state.removeInterest,
}))

import { DashboardPage } from './DashboardPage'

const person: NamedUser = { id: 'user-2', firstName: 'Lee', lastName: 'Chen' }

function calendar(overrides: Partial<CalendarSummary> = {}): CalendarSummary {
  return {
    id: 'cal-1',
    owner: { id: 'owner-1', name: 'Lee Chen' },
    slotCount: 2,
    accessId: 'access-1',
    ...overrides,
  }
}

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'act-1',
    slotId: 'slot-1',
    category: 'coffee',
    title: 'Coffee and a walk',
    description: 'A relaxed catch-up.',
    status: 'Open',
    interestedCount: 1,
    interestedUsers: [person],
    viewerInterested: false,
    ...overrides,
  }
}

function slot(overrides: Partial<SlotSummary> = {}): SlotSummary {
  const date = overrides.date ?? shiftDateKey(todayKey(), 1)
  return {
    id: 'slot-1',
    ownerId: 'owner-1',
    ownerName: 'Lee Chen',
    date,
    start: '17:00',
    end: '19:00',
    status: 'Open',
    activities: [],
    ...overrides,
    endDate: overrides.endDate ?? date,
  }
}

function renderPage({
  calendars: calendarList = [calendar()],
  slots: slotList = [],
  slotsPending = false,
  slotsError = false,
}: {
  calendars?: CalendarSummary[]
  slots?: SlotSummary[]
  slotsPending?: boolean
  slotsError?: boolean
} = {}) {
  state.listResult.mockReturnValue({
    items: calendarList,
    loading: false,
    error: false,
    reload: vi.fn(),
  })
  state.slotsResult.mockReturnValue({
    data: slotsError ? undefined : slotList,
    isPending: slotsPending,
    isError: slotsError,
    refetch: vi.fn(),
  })
  render(<DashboardPage />)
}

function detailPanel() {
  return within(screen.getAllByLabelText('Slot details')[0])
}

function timeline() {
  return within(document.querySelector('.dashboard-column') as HTMLElement)
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.mobileMatches = false
    state.addInterest.mockResolvedValue(undefined)
    state.removeInterest.mockResolvedValue(undefined)
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(max-width: 1023px)' ? state.mobileMatches : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('renders the overview header, stats, focus card and navigation links only', () => {
    renderPage({
      calendars: [calendar(), calendar({ id: 'cal-2', owner: { id: 'owner-2', name: 'Sam Diaz' } })],
      slots: [slot({ activities: [activity(), activity({ id: 'act-2', category: 'cinema' })] })],
    })

    expect(screen.getByText('A little time, a lot of possibility')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: "Life's better together." })).toBeInTheDocument()
    expect(screen.getByText('Find the overlap. Make a plan. See your people.')).toBeInTheDocument()
    expect(screen.getAllByText('2')[0]).toBeInTheDocument()
    expect(screen.getByText('This week', { selector: '.stat__label' })).toBeInTheDocument()
    expect(screen.getByText('Your circle')).toBeInTheDocument()
    expect(screen.getByText('Count me in')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manage my calendar' })).toHaveAttribute('href', '/mycalendar')
    expect(screen.getByRole('link', { name: 'Browse people' })).toHaveAttribute('href', '/othercalendars')
    expect(screen.getByLabelText('Next up')).toHaveTextContent('Lee Chen')
    expect(screen.queryByText('Share my calendar')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New slot' })).not.toBeInTheDocument()
  })

  it('shows the end date for overnight slots in the focus card and detail panel', async () => {
    const user = userEvent.setup()
    const date = shiftDateKey(todayKey(), 1)
    const endDate = shiftDateKey(date, 1)
    const overnight = slot({
      date,
      endDate,
      start: '23:00',
      end: '02:00',
      activities: [activity()],
    })
    renderPage({ slots: [overnight] })

    const label = formatSlotTime(overnight)
    expect(within(screen.getByLabelText('Next up')).getByText(label)).toBeInTheDocument()

    await user.click(timeline().getByRole('button', { name: /23:00/ }))
    const panel = detailPanel()
    expect(panel.getAllByText(label).length).toBeGreaterThan(0)
    expect(panel.getByText('+1 day')).toBeInTheDocument()
    expect(panel.getByText(
      `${getDateParts(date).longDate} → ${getDateParts(endDate).longDate}`,
    )).toBeInTheDocument()
  })

  it('composes the owner chips with the week strip date filter', async () => {
    const user = userEvent.setup()
    const today = todayKey()
    renderPage({
      slots: [
        slot({ id: 'slot-today', ownerId: 'owner-1', date: today, start: '09:00', end: '10:00' }),
        slot({ id: 'slot-later', ownerId: 'owner-1', date: shiftDateKey(today, 2), start: '11:00', end: '12:00' }),
        slot({ id: 'slot-other', ownerId: 'owner-2', date: today, start: '13:00', end: '14:00' }),
      ],
    })

    expect(timeline().getByText('13:00–14:00')).toBeInTheDocument()
    const ownerFilter = screen.getByRole('group', { name: 'Filter by person' })
    await user.click(within(ownerFilter).getByRole('button', { name: /Lee Chen/ }))
    expect(timeline().queryByText('13:00–14:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: getDateParts(today).longDate }))
    expect(timeline().getByText('09:00–10:00')).toBeInTheDocument()
    expect(timeline().queryByText('11:00–12:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show all dates' }))
    expect(timeline().getByText('11:00–12:00')).toBeInTheDocument()
  })

  it('keeps own slots read-only with no management or interested disclosure', async () => {
    const user = userEvent.setup()
    renderPage({
      slots: [slot({ ownerId: 'me', ownerName: 'You', activities: [activity()] })],
    })

    await user.click(screen.getByRole('button', { name: /17:00/ }))
    const panel = detailPanel()

    expect(panel.getByText('Your free time')).toBeInTheDocument()
    expect(panel.getByText('Your slot')).toBeInTheDocument()
    expect(panel.getByText('What sounds good?')).toBeInTheDocument()
    expect(panel.getByText(/2 hours/)).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Edit slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Cancel slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Add an activity' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Close activity' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: /Interested people/ })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: "I'm in" })).not.toBeInTheDocument()
    expect(screen.queryByText('Close slot')).not.toBeInTheDocument()
  })

  it('offers only interest actions for other people and confirms closed removal', async () => {
    const user = userEvent.setup()
    renderPage({
      slots: [
        slot({
          activities: [activity({ status: 'Closed', viewerInterested: true, interestedUsers: [person] })],
        }),
      ],
    })

    await user.click(screen.getByRole('button', { name: /17:00/ }))
    const panel = detailPanel()
    expect(panel.getByText('What could we do?')).toBeInTheDocument()
    expect(panel.getByText('Lee Chen', { selector: '.detail-owner__name' })).toBeInTheDocument()

    await user.click(panel.getByRole('button', { name: "You're in" }))
    expect(screen.getByText('Remove your interest?')).toBeInTheDocument()
    expect(
      screen.getByText(
        'This activity is closed. If you remove your interest, you will no longer have access to it.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove interest' }))
    await waitFor(() => expect(state.removeInterest).toHaveBeenCalledWith('act-1'))
  })

  it('opens a focus-trapped sheet for small screens', async () => {
    state.mobileMatches = true
    const user = userEvent.setup()
    renderPage({ slots: [slot({ activities: [activity()] })] })

    await user.click(screen.getByRole('button', { name: /17:00/ }))
    const dialog = screen.getByRole('dialog', { name: 'Slot detail' })
    expect(dialog).toBeInTheDocument()
    expect(document.body.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Slot detail' })).not.toBeInTheDocument())
    expect(document.body.style.overflow).not.toBe('hidden')
  })

  it('shows the empty focus copy when there are no slots', () => {
    renderPage({ slots: [] })
    expect(
      within(screen.getByLabelText('Next up')).getByText(
        'Nothing planned yet. A little free time goes a long way.',
      ),
    ).toBeInTheDocument()
  })
})
