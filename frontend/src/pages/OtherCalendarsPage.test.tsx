import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../lib/api'
import { formatSlotTime, getDateParts, shiftDateKey, todayKey, weekDateKeys } from '../lib/date-format'
import { allSlotFilters } from '../lib/slot-filters'
import type { Activity, CalendarSummary, NamedUser, SlotSummary } from '../lib/types'

const state = vi.hoisted(() => ({
  listResult: vi.fn(),
  slotsResult: vi.fn(),
  showToast: vi.fn(),
  navigate: vi.fn(),
  archive: vi.fn(),
  addInterest: vi.fn(),
  removeInterest: vi.fn(),
  user: { id: 'me', name: 'Me User' } as { id: string; name: string } | null,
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

vi.mock('../auth/use-auth', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: state.user,
    refresh: vi.fn(),
    signOut: vi.fn(),
  }),
}))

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

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api')
  return {
    ...actual,
    getOtherCalendars: vi.fn(),
    archiveAccessibleCalendar: state.archive,
    addInterest: state.addInterest,
    removeInterest: state.removeInterest,
  }
})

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
  const date = overrides.date ?? shiftDateKey(todayKey(), 1)
  return {
    id: 'slot-1',
    ownerId: 'owner-1',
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

function ownerCards() {
  return within(screen.getByRole('region', { name: 'Shared calendars' }))
}

function archivedCards() {
  return within(screen.getByRole('region', { name: 'Archived calendars' }))
}

function filterSelect(label: 'Category' | 'Status' | 'Owner') {
  return screen.getByLabelText(label) as HTMLSelectElement
}

function slotCount() {
  const heading = screen.getByRole('heading', { name: 'The days ahead' })
  return within(heading.parentElement as HTMLElement).getByText(/^\d+$/)
}

describe('OtherCalendarsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'me', name: 'Me User' }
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

    expect(ownerCards().getByRole('button', { name: /Lee Chen/ })).toHaveAttribute('aria-pressed', 'true')
    expect(ownerCards().getByRole('button', { name: /Sam Rivera/ })).toHaveAttribute(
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

  it('labels the current user calendar as You and hides its archive action', () => {
    const self = calendar({
      id: 'cal-me',
      accessId: undefined,
      owner: { id: 'me', name: 'Me User' },
      slotCount: 1,
      isSelf: true,
    })
    renderPage({
      calendars: [calendar(), self],
      slots: [slot({ ownerId: 'me', ownerName: 'Me User' })],
    })

    const selfButton = ownerCards().getByRole('button', { name: /You/ })
    expect(selfButton).toBeInTheDocument()
    expect(ownerCards().queryByText('Me User')).not.toBeInTheDocument()
    expect(ownerCards().getByRole('button', { name: /Sam Rivera/ })).toBeInTheDocument()

    const selfCard = selfButton.closest('article') as HTMLElement
    expect(within(selfCard).queryByRole('button', { name: /Archive calendar/ })).toBeNull()

    const ownerSelect = filterSelect('Owner')
    expect(within(ownerSelect).getByRole('option', { name: 'You' })).toBeInTheDocument()
  })

  it('labels own slots as You and never shows interest controls for them', async () => {
    const user = userEvent.setup()
    const date = weekDateKeys(todayKey())[0]
    const self = calendar({
      id: 'cal-me',
      accessId: undefined,
      owner: { id: 'me', name: 'Me User' },
      isSelf: true,
    })
    renderPage({
      calendars: [self],
      slots: [
        slot({
          id: 'mine',
          date,
          ownerId: 'me',
          ownerName: 'Me User',
          activities: [activity()],
        }),
      ],
    })

    const row = screen.getByRole('button', { name: /17:00/ })
    expect(within(row).getByText('You')).toBeInTheDocument()

    await user.click(row)
    const panel = detailPanel()
    expect(panel.getByText('You')).toBeInTheDocument()
    expect(panel.getByText('Your slot')).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: "I'm in" })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: "You're in" })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Week' }))
    const column = screen.getByRole('region', { name: getDateParts(date).longDate })
    expect(within(column).getByText('You')).toBeInTheDocument()
  })

  it('shows the server detail when an interest request is rejected as an owner', async () => {
    const user = userEvent.setup()
    renderPage({ slots: [slot({ activities: [activity()] })] })
    state.addInterest.mockRejectedValueOnce(new ApiError('You are the owner.', 409))

    await user.click(screen.getByRole('button', { name: /17:00/ }))
    await user.click(detailPanel().getByRole('button', { name: "I'm in" }))

    await waitFor(() => {
      expect(state.showToast).toHaveBeenCalledWith('You are the owner.')
    })
    expect(state.showToast).not.toHaveBeenCalledWith('That change could not be saved. Please try again.')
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

    await user.click(ownerCards().getByRole('button', { name: /Sam Rivera/ }))
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: getDateParts(today).longDate }))
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('11:00–12:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show all dates' }))
    expect(screen.getByText('11:00–12:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()

    await user.click(ownerCards().getByRole('button', { name: /Sam Rivera/ }))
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
      expect(screen.queryByRole('region', { name: 'Shared calendars' })).not.toBeInTheDocument()
      expect(archivedCards().getByText('Sam Rivera')).toBeInTheDocument()
      expect(archivedCards().getByRole('button', { name: /Unarchive calendar/ })).toBeInTheDocument()
    })

    const undo = state.showToast.mock.calls[0][1] as () => void
    await act(async () => {
      undo()
      await Promise.resolve()
    })

    expect(state.archive).toHaveBeenCalledWith('access-1', false)
    await waitFor(() => {
      expect(ownerCards().getByText('Sam Rivera')).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Archived calendars' })).not.toBeInTheDocument()
    })
  })

  it('unarchives a calendar from the archived section', async () => {
    const user = userEvent.setup()
    const archived = calendar({
      id: 'cal-archived',
      accessId: 'access-archived',
      owner: { id: 'owner-archived', name: 'Lee Chen' },
      archivedByVisitor: true,
    })
    renderPage({ calendars: [calendar(), archived] })

    expect(archivedCards().getByText('Lee Chen')).toBeInTheDocument()
    await user.click(archivedCards().getByRole('button', { name: /Unarchive calendar/ }))

    await waitFor(() => {
      expect(state.archive).toHaveBeenCalledWith('access-archived', false)
    })
    expect(state.showToast).toHaveBeenCalledWith('Calendar restored.')
    await waitFor(() => {
      expect(ownerCards().getByText('Lee Chen')).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Archived calendars' })).not.toBeInTheDocument()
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

  it('shows the year beside the week range in both views', async () => {
    const user = userEvent.setup()
    const year = String(new Date().getFullYear())

    renderPage({ slots: [slot()] })
    expect(screen.getByText(year)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(screen.getByText(year)).toBeInTheDocument()
  })

  it('navigates weeks with owner filtering and excluded cancelled slots', async () => {
    const user = userEvent.setup()
    const nextDate = shiftDateKey(weekDateKeys(todayKey())[0], 7)
    const lee = calendar({
      id: 'cal-2',
      accessId: 'access-2',
      owner: { id: 'owner-2', name: 'Lee Chen' },
    })

    renderPage({
      calendars: [calendar(), lee],
      slots: [
        slot({ id: 'sam', ownerId: 'owner-1', date: nextDate, start: '08:00', end: '09:00' }),
        slot({
          id: 'lee',
          ownerId: 'owner-2',
          ownerName: 'Lee Chen',
          date: nextDate,
          start: '13:00',
          end: '14:00',
        }),
        slot({
          id: 'cancelled',
          ownerId: 'owner-2',
          date: nextDate,
          start: '15:00',
          end: '16:00',
          status: 'Cancelled',
        }),
      ],
      search: 'owner=owner-2',
    })

    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(screen.queryByText('08:00–09:00')).not.toBeInTheDocument()
    expect(screen.queryByText('15:00–16:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next week' }))
    const nextColumn = screen.getByRole('region', { name: getDateParts(nextDate).longDate })
    expect(within(nextColumn).getByRole('button', { name: '13:00–14:00' })).toBeInTheDocument()
    expect(within(nextColumn).getByText('Lee Chen')).toBeInTheDocument()
    expect(screen.queryByText('08:00–09:00')).not.toBeInTheDocument()
    expect(screen.queryByText('15:00–16:00')).not.toBeInTheDocument()
  })

  it('renders overnight slots under their start date in list, detail and week views', async () => {
    const user = userEvent.setup()
    const date = weekDateKeys(todayKey())[0]
    const endDate = shiftDateKey(date, 1)
    const overnight = slot({
      id: 'overnight',
      ownerName: 'Sam Rivera',
      date,
      endDate,
      start: '23:00',
      end: '02:00',
      activities: [activity()],
    })
    renderPage({ slots: [overnight] })

    const label = formatSlotTime(overnight)
    const startGroup = screen.getByRole('region', { name: getDateParts(date).longDate })
    expect(within(startGroup).getByText(label)).toBeInTheDocument()
    expect(within(startGroup).getByText('+1 day')).toBeInTheDocument()
    expect(
      screen.queryByRole('region', { name: getDateParts(endDate).longDate }),
    ).not.toBeInTheDocument()

    await user.click(within(startGroup).getByRole('button', { name: /23:00/ }))
    const panel = detailPanel()
    expect(panel.getAllByText(label).length).toBeGreaterThan(0)
    expect(panel.getByText('+1 day')).toBeInTheDocument()
    expect(panel.getByText(
      `${getDateParts(date).longDate} → ${getDateParts(endDate).longDate}`,
    )).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Edit slot' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Week' }))
    const startColumn = screen.getByRole('region', { name: getDateParts(date).longDate })
    expect(within(startColumn).getByRole('button', { name: label })).toBeInTheDocument()
    expect(within(startColumn).getByText('+1 day')).toBeInTheDocument()
  })

  it('keeps list view grouping and day filtering intact alongside week controls', async () => {
    const user = userEvent.setup()
    const weekStart = weekDateKeys(todayKey())[0]
    const secondDay = shiftDateKey(weekStart, 1)

    renderPage({
      slots: [
        slot({ id: 'first', date: weekStart, start: '08:00', end: '09:00' }),
        slot({ id: 'second', date: secondDay, start: '13:00', end: '14:00' }),
      ],
    })

    expect(screen.getByText('08:00–09:00')).toBeInTheDocument()
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: getDateParts(secondDay).longDate }))
    expect(screen.queryByText('08:00–09:00')).not.toBeInTheDocument()
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show all dates' }))
    expect(screen.getByText('08:00–09:00')).toBeInTheDocument()
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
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

  it('filters shared slots by category and updates the count', async () => {
    const user = userEvent.setup()
    const lee = calendar({ id: 'cal-2', accessId: 'access-2', owner: { id: 'owner-2', name: 'Lee Chen' } })
    renderPage({
      calendars: [calendar(), lee],
      slots: [
        slot({
          id: 'coffee',
          start: '09:00',
          end: '10:00',
          ownerName: 'Sam Rivera',
          activities: [activity({ id: 'a-coffee', category: 'coffee' })],
        }),
        slot({
          id: 'outdoors',
          ownerId: 'owner-2',
          ownerName: 'Lee Chen',
          start: '13:00',
          end: '14:00',
          activities: [activity({ id: 'a-hike', category: 'hiking' })],
        }),
      ],
    })

    await user.selectOptions(filterSelect('Category'), 'hiking')

    expect(screen.queryByText('09:00–10:00')).not.toBeInTheDocument()
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('1')
  })

  it('excludes cancelled slots by default but shows them for an explicit status filter', async () => {
    const user = userEvent.setup()
    renderPage({
      slots: [
        slot({ id: 'open', start: '09:00', end: '10:00', status: 'Open' }),
        slot({ id: 'cancelled', start: '15:00', end: '16:00', status: 'Cancelled' }),
      ],
    })

    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('15:00–16:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('1')

    const status = filterSelect('Status')
    await user.selectOptions(status, 'Cancelled')
    expect(status).toHaveValue('Cancelled')
    expect(screen.getByText('15:00–16:00')).toBeInTheDocument()
    expect(screen.queryByText('09:00–10:00')).not.toBeInTheDocument()

    await user.selectOptions(status, allSlotFilters)
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('15:00–16:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('1')
  })

  it('integrates the owner select with the owner query param and calendar cards', async () => {
    const user = userEvent.setup()
    const lee = calendar({ id: 'cal-2', accessId: 'access-2', owner: { id: 'owner-2', name: 'Lee Chen' } })
    renderPage({
      calendars: [calendar(), lee],
      slots: [
        slot({ id: 'sam', start: '09:00', end: '10:00', ownerName: 'Sam Rivera' }),
        slot({
          id: 'lee',
          ownerId: 'owner-2',
          ownerName: 'Lee Chen',
          start: '13:00',
          end: '14:00',
        }),
      ],
      search: 'owner=owner-2',
    })

    const owners = filterSelect('Owner')
    expect(owners).toHaveValue('owner-2')
    expect(ownerCards().getByRole('button', { name: /Lee Chen/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
    expect(screen.queryByText('09:00–10:00')).not.toBeInTheDocument()

    await user.selectOptions(owners, allSlotFilters)
    expect(owners).toHaveValue(allSlotFilters)
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
    expect(ownerCards().getByRole('button', { name: /Lee Chen/ })).toHaveAttribute('aria-pressed', 'false')

    await user.selectOptions(owners, 'owner-1')
    expect(owners).toHaveValue('owner-1')
    expect(ownerCards().getByRole('button', { name: /Sam Rivera/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()
  })

  it('combines category, status, owner and day filters and clears them together', async () => {
    const user = userEvent.setup()
    const weekStart = weekDateKeys(todayKey())[0]
    const secondDay = shiftDateKey(weekStart, 1)
    const lee = calendar({ id: 'cal-2', accessId: 'access-2', owner: { id: 'owner-2', name: 'Lee Chen' } })
    renderPage({
      calendars: [calendar(), lee],
      slots: [
        slot({
          id: 'match',
          date: weekStart,
          start: '09:00',
          end: '10:00',
          ownerName: 'Sam Rivera',
          activities: [activity({ id: 'a-match', category: 'coffee' })],
        }),
        slot({
          id: 'confirmed',
          date: weekStart,
          start: '11:00',
          end: '12:00',
          ownerName: 'Sam Rivera',
          status: 'Confirmed',
          activities: [activity({ id: 'a-confirmed', category: 'coffee' })],
        }),
        slot({
          id: 'lee',
          date: weekStart,
          start: '13:00',
          end: '14:00',
          ownerId: 'owner-2',
          ownerName: 'Lee Chen',
          activities: [activity({ id: 'a-lee', category: 'coffee' })],
        }),
        slot({
          id: 'hiking',
          date: secondDay,
          start: '15:00',
          end: '16:00',
          ownerName: 'Sam Rivera',
          activities: [activity({ id: 'a-hiking', category: 'hiking' })],
        }),
      ],
    })

    await user.selectOptions(filterSelect('Category'), 'coffee')
    await user.selectOptions(filterSelect('Status'), 'Open')
    await user.selectOptions(filterSelect('Owner'), 'owner-1')

    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('11:00–12:00')).not.toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('1')

    await user.click(screen.getByRole('button', { name: getDateParts(secondDay).longDate }))
    expect(screen.getByText('Nothing on this day.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('15:00–16:00')).toBeInTheDocument()
    expect(screen.queryByText('09:00–10:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('4')
    expect(filterSelect('Owner')).toHaveValue(allSlotFilters)
  })

  it('keeps overnight slots on their start date in week view while filtering', async () => {
    const user = userEvent.setup()
    const date = weekDateKeys(todayKey())[0]
    const overnight = slot({
      id: 'overnight',
      date,
      endDate: shiftDateKey(date, 1),
      start: '23:00',
      end: '02:00',
      ownerName: 'Sam Rivera',
      activities: [activity({ id: 'overnight-activity', category: 'coffee' })],
    })
    renderPage({
      slots: [
        overnight,
        slot({
          id: 'other',
          date,
          start: '08:00',
          end: '09:00',
          status: 'Closed',
          ownerName: 'Sam Rivera',
          activities: [activity({ id: 'other-activity', category: 'hiking' })],
        }),
      ],
    })

    await user.click(screen.getByRole('button', { name: 'Week' }))
    await user.selectOptions(filterSelect('Category'), 'coffee')

    const column = screen.getByRole('region', { name: getDateParts(date).longDate })
    expect(within(column).getByRole('button', { name: formatSlotTime(overnight) })).toBeInTheDocument()
    expect(within(column).getByText('+1 day')).toBeInTheDocument()
    expect(within(column).queryByRole('button', { name: '08:00–09:00' })).not.toBeInTheDocument()
  })
})
