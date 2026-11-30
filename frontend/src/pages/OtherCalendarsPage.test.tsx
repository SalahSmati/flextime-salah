import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDateParts, shiftDateKey, todayKey } from '../lib/date-format'
import type { Activity, CalendarSummary, NamedUser, SlotSummary } from '../lib/types'

const state = vi.hoisted(() => ({
  listResult: vi.fn(),
  slotsResult: vi.fn(),
  showToast: vi.fn(),
  navigate: vi.fn(),
  archive: vi.fn(),
  addInterest: vi.fn(),
  removeInterest: vi.fn(),
  search: '',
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

vi.mock('react-router-dom', async () => {
  const { useState } = await import('react')
  return {
    useOutletContext: () => ({ showToast: state.showToast, openNewSlot: vi.fn() }),
    useNavigate: () => state.navigate,
    useSearchParams: () => {
      const [search, setSearch] = useState(state.search)
      return [
        new URLSearchParams(search),
        (params: URLSearchParams) => setSearch(params.toString()),
      ]
    },
  }
})

vi.mock('../lib/use-api-list', () => ({
  useApiList: () => state.listResult(),
}))

vi.mock('../lib/dashboard-queries', () => ({
  useSlots: () => state.slotsResult(),
  useDashboardActions: () => state.actions,
  useInterestedUsers: () => ({
    data: [],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

vi.mock('../lib/api', () => ({
  getAccessibleCalendars: vi.fn(),
  archiveAccessibleCalendar: state.archive,
  addInterest: state.addInterest,
  removeInterest: state.removeInterest,
}))

import { OtherCalendarsPage } from './OtherCalendarsPage'

const archivedToast = 'Calendar archived. Nobody was notified.'

function calendar(overrides: Partial<CalendarSummary> = {}): CalendarSummary {
  return {
    id: 'cal-1',
    owner: { id: 'owner-1', name: 'Sam Rivera' },
    slotCount: 2,
    accessId: 'access-1',
    ...overrides,
  }
}

const person: NamedUser = { id: 'user-2', firstName: 'Lee', lastName: 'Chen' }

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
  return {
    id: 'slot-1',
    ownerId: 'owner-1',
    date: shiftDateKey(todayKey(), 1),
    start: '17:00',
    end: '19:00',
    status: 'Open',
    activities: [],
    ...overrides,
  }
}

function renderPage({
  calendars: calendarList = [calendar()],
  slots: slotList = [],
  calendarsLoading = false,
  calendarsError = false,
  slotsPending = false,
  slotsError = false,
  search = '',
}: {
  calendars?: CalendarSummary[]
  slots?: SlotSummary[]
  calendarsLoading?: boolean
  calendarsError?: boolean
  slotsPending?: boolean
  slotsError?: boolean
  search?: string
} = {}) {
  state.search = search
  state.listResult.mockReturnValue({
    items: calendarList,
    loading: calendarsLoading,
    error: calendarsError,
    reload: vi.fn(),
  })
  state.slotsResult.mockReturnValue({
    data: slotsError ? undefined : slotList,
    isPending: slotsPending,
    isError: slotsError,
    refetch: vi.fn(),
  })
  render(<OtherCalendarsPage />)
}

function detailPanel() {
  return within(screen.getAllByLabelText('Slot details')[0])
}

describe('OtherCalendarsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.archive.mockResolvedValue(undefined)
    state.addInterest.mockResolvedValue(undefined)
    state.removeInterest.mockResolvedValue(undefined)
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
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

  it('renders the exact header and API-provided calendar counts', () => {
    renderPage({ calendars: [calendar({ slotCount: 3 })] })

    expect(screen.getByText('Good company starts here')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your people, their plans.' })).toBeInTheDocument()
    expect(
      screen.getByText('The calendars shared with you. Find a moment to connect.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Sam Rivera')).toBeInTheDocument()
    expect(screen.getByText('3 upcoming slots')).toBeInTheDocument()
  })

  it('selects the calendar owner supplied by a shared link', () => {
    const other = calendar({ id: 'cal-2', accessId: 'access-2', owner: { id: 'owner-2', name: 'Lee Chen' } })
    renderPage({
      calendars: [calendar(), other],
      slots: [
        slot({ id: 'slot-sam', ownerId: 'owner-1', start: '09:00', end: '10:00' }),
        slot({ id: 'slot-lee', ownerId: 'owner-2', start: '13:00', end: '14:00' }),
      ],
      search: 'owner=owner-2',
    })

    expect(screen.getByRole('button', { name: /Lee Chen/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Sam Rivera/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
    expect(screen.queryByText('09:00–10:00')).not.toBeInTheDocument()
  })

  it('shows the API-provided owner name on slot rows', () => {
    renderPage({ slots: [slot({ ownerName: 'Jordan Blake' })] })

    const row = screen.getByRole('button', { name: /17:00/ })
    expect(within(row).getByText('Jordan Blake')).toBeInTheDocument()
  })

  it('composes the owner card filter with the week date filter', async () => {
    const user = userEvent.setup()
    const today = todayKey()
    renderPage({
      calendars: [
        calendar({ id: 'cal-1', owner: { id: 'owner-1', name: 'Sam Rivera' } }),
        calendar({ id: 'cal-2', accessId: 'access-2', owner: { id: 'owner-2', name: 'Lee Chen' } }),
      ],
      slots: [
        slot({ id: 'slot-today', date: today, start: '09:00', end: '10:00', ownerId: 'owner-1' }),
        slot({ id: 'slot-later', date: shiftDateKey(today, 2), start: '11:00', end: '12:00', ownerId: 'owner-1' }),
        slot({ id: 'slot-other', date: today, start: '13:00', end: '14:00', ownerId: 'owner-2' }),
      ],
    })

    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Sam Rivera/ }))
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: getDateParts(today).longDate }))
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('11:00–12:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show all dates' }))
    expect(screen.getByText('11:00–12:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Sam Rivera/ }))
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
  })

  it('archives a calendar with an undo toast', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: /Archive calendar/ }))

    await waitFor(() => {
      expect(state.archive).toHaveBeenCalledWith('access-1', true)
    })
    expect(state.showToast).toHaveBeenCalledWith(archivedToast, expect.any(Function))
    await waitFor(() => {
      expect(screen.queryByText('Sam Rivera')).not.toBeInTheDocument()
    })

    const undo = state.showToast.mock.calls[0][1] as () => void
    await act(async () => {
      undo()
      await Promise.resolve()
    })

    expect(state.archive).toHaveBeenCalledWith('access-1', false)
    await waitFor(() => {
      expect(screen.getByText('Sam Rivera')).toBeInTheDocument()
    })
  })

  it('uses a read-only detail panel with visitor-only interest actions', async () => {
    const user = userEvent.setup()
    renderPage({ slots: [slot({ activities: [activity()] })] })

    await user.click(screen.getByRole('button', { name: /17:00/ }))
    const panel = detailPanel()

    expect(panel.getByLabelText('Lee Chen')).toBeInTheDocument()
    expect(panel.getByText('1 person interested')).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Edit slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Cancel slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Add an activity' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Close activity' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Reopen activity' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(screen.queryByText('Close slot')).not.toBeInTheDocument()

    await user.click(panel.getByRole('button', { name: "I'm in" }))

    await waitFor(() => {
      expect(state.addInterest).toHaveBeenCalledWith('act-1')
    })
    expect(detailPanel().getByRole('button', { name: "You're in" })).toBeInTheDocument()
  })

  it('confirms before removing interest from a closed activity', async () => {
    const user = userEvent.setup()
    renderPage({
      slots: [
        slot({
          activities: [
            activity({ status: 'Closed', viewerInterested: true, interestedUsers: [person] }),
          ],
        }),
      ],
    })

    await user.click(screen.getByRole('button', { name: /17:00/ }))
    await user.click(detailPanel().getByRole('button', { name: "You're in" }))

    expect(screen.getByText('Remove your interest?')).toBeInTheDocument()
    expect(
      screen.getByText(
        'This activity is closed. If you remove your interest, you will no longer have access to it.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove interest' }))

    await waitFor(() => {
      expect(state.removeInterest).toHaveBeenCalledWith('act-1')
    })
  })

  it('validates a pasted private link before navigating', async () => {
    const user = userEvent.setup()
    renderPage({ calendars: [] })

    expect(
      screen.getByText('Nothing planned yet. Open a private link from a friend to get started.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open calendar' }))
    expect(screen.getByRole('alert')).toHaveTextContent("That link doesn't look right.")
    expect(state.navigate).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Private FlexTime link'), 'token-abc')
    await user.click(screen.getByRole('button', { name: 'Open calendar' }))
    expect(state.navigate).toHaveBeenCalledWith('/calendar/token-abc')

    const fullLink = ['https://host.test', 'calendar', 'token-xyz'].join('/')
    await user.clear(screen.getByLabelText('Private FlexTime link'))
    await user.type(screen.getByLabelText('Private FlexTime link'), fullLink)
    await user.click(screen.getByRole('button', { name: 'Open calendar' }))
    expect(state.navigate).toHaveBeenCalledWith('/calendar/token-xyz')
  })
})
