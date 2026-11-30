import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatSlotTime, getDateParts, shiftDateKey, todayKey, weekDateKeys } from '../lib/date-format'
import { allSlotFilters } from '../lib/slot-filters'
import type { Activity, SlotSummary, Visitor } from '../lib/types'

const done = async () => true

const state = vi.hoisted(() => ({
  slotsQuery: vi.fn(),
  calendarQuery: vi.fn(),
  interestedQuery: vi.fn(),
  slotRefetch: vi.fn(),
  showToast: vi.fn(),
  setSearchParams: vi.fn(),
  searchValue: null as string | null,
  actions: {
    createSlot: vi.fn(),
    editSlot: vi.fn(),
    cancelSlot: vi.fn(),
    addActivity: vi.fn(),
    editActivity: vi.fn(),
    setActivityStatus: vi.fn(),
    updateAccess: vi.fn(),
  },
}))

vi.mock('react-router-dom', () => ({
  useOutletContext: () => ({ showToast: state.showToast, openNewSlot: vi.fn() }),
  useSearchParams: () => [{ get: () => state.searchValue }, state.setSearchParams],
}))

vi.mock('../auth/use-auth', () => ({
  useAuth: () => ({ status: 'authenticated', user: { id: 'owner', name: 'Owner' } }),
}))

vi.mock('../lib/dashboard-queries', () => ({
  useSlots: () => state.slotsQuery(),
  useMyCalendar: () => state.calendarQuery(),
  useDashboardActions: () => state.actions,
  useInterestedUsers: (activityId: string, enabled: boolean) =>
    state.interestedQuery(activityId, enabled),
}))

import { MyCalendarPage } from './MyCalendarPage'

const shareUrl = 'https://private.test/calendar/only-from-the-api'
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')

function setMobileViewport(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(max-width: 1023px)' ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'activity-1',
    slotId: 'slot-1',
    category: 'coffee',
    title: 'Coffee with Sam',
    description: '',
    status: 'Open',
    interestedCount: 0,
    ...overrides,
  }
}

function slot(overrides: Partial<SlotSummary> = {}): SlotSummary {
  const date = overrides.date ?? shiftDateKey(todayKey(), 1)
  return {
    id: 'slot-1',
    ownerId: 'owner',
    date,
    start: '17:00',
    end: '19:00',
    status: 'Open',
    activities: [],
    ...overrides,
    endDate: overrides.endDate ?? date,
  }
}

function visitor(overrides: Partial<Visitor> = {}): Visitor {
  return {
    id: 'visitor-1',
    firstName: 'Sam',
    lastName: 'Rivera',
    accessId: 'access-1',
    blocked: false,
    ...overrides,
  }
}

function renderPage({
  slots: slotList = [],
  visitors: visitorList = [],
  url: urlValue = shareUrl,
  slotsPending = false,
  slotsError = false,
  calendarPending = false,
  calendarError = false,
}: {
  slots?: SlotSummary[]
  visitors?: Visitor[]
  url?: string | undefined
  slotsPending?: boolean
  slotsError?: boolean
  calendarPending?: boolean
  calendarError?: boolean
} = {}) {
  state.slotsQuery.mockReturnValue({
    data: slotsError ? undefined : slotList,
    isPending: slotsPending,
    isError: slotsError,
    refetch: state.slotRefetch,
  })
  state.calendarQuery.mockReturnValue({
    data: { shareUrl: urlValue, visitors: visitorList },
    isPending: calendarPending,
    isError: calendarError,
    refetch: vi.fn(),
  })
  state.interestedQuery.mockReturnValue({
    data: [],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  })
  state.slotRefetch.mockResolvedValue({ data: slotList })
  render(<MyCalendarPage />)
}

function detailPanel() {
  return within(screen.getAllByLabelText('Slot details')[0])
}

function filterSelect(label: 'Category' | 'Status' | 'Owner') {
  return screen.getByLabelText(label) as HTMLSelectElement
}

function slotCount() {
  const heading = screen.getByRole('heading', { name: 'Your availability' })
  return within(heading.parentElement as HTMLElement).getByText(/^\d+$/)
}

describe('MyCalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.searchValue = null
    Object.assign(state.actions, {
      createSlot: vi.fn(done),
      editSlot: vi.fn(done),
      cancelSlot: vi.fn(done),
      addActivity: vi.fn(done),
      editActivity: vi.fn(done),
      setActivityStatus: vi.fn(done),
      updateAccess: vi.fn(done),
    })
    state.setSearchParams.mockImplementation((next: URLSearchParams) => {
      state.searchValue = next.get('new')
    })
    setMobileViewport(false)
    Element.prototype.scrollIntoView = vi.fn()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    })
  })

  afterEach(() => {
    cleanup()
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', originalMatchMedia)
    } else {
      delete (window as { matchMedia?: unknown }).matchMedia
    }
  })

  it('shows the invite-only banner and grouped availability with defensive filtering', () => {
    renderPage({
      slots: [
        slot({
          id: 'old',
          date: shiftDateKey(todayKey(), -8),
          start: '08:00',
          end: '09:00',
          activities: [activity({ interestedCount: 99 })],
        }),
        slot({
          id: 'later',
          start: '20:00',
          end: '21:00',
          activities: [activity({ interestedCount: 2 })],
        }),
        slot({
          id: 'earlier',
          start: '17:00',
          end: '19:00',
          activities: [activity(), activity({ id: 'activity-2', interestedCount: 1 })],
        }),
        slot({ id: 'other-day', date: shiftDateKey(todayKey(), 3), ownerId: 'someone-else' }),
      ],
    })

    expect(screen.getByText('Your calendar, invite-only')).toBeInTheDocument()
    expect(screen.getByText(shareUrl)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Visitors' })).toBeInTheDocument()

    const availabilityHeading = screen.getByRole('heading', { name: 'Your availability' })
    expect(availabilityHeading).toBeInTheDocument()
    expect(within(availabilityHeading.parentElement!).getByText('2')).toBeInTheDocument()
    expect(screen.queryByText('99 interested')).not.toBeInTheDocument()

    const times = screen
      .getAllByText(/^\d{2}:\d{2}–\d{2}:\d{2}$/)
      .map((node) => node.textContent)
    expect(times).toEqual(['17:00–19:00', '20:00–21:00'])

    expect(screen.getByText('2 interested')).toBeInTheDocument()
    expect(screen.getByText('1 interested')).toBeInTheDocument()
  })

  it('copies the API URL and shows a dialog containing it when the clipboard fails', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(shareUrl)
    expect(state.showToast).toHaveBeenCalledWith('Private link copied. Send it to your people!')

    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('blocked')) },
      configurable: true,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }))
    const dialog = screen.getByRole('dialog', { name: 'Copy this link' })
    expect(within(dialog).getByText(shareUrl)).toBeInTheDocument()
  })

  it('opens the slot modal from ?new=1 with the required defaults and validation', async () => {
    state.searchValue = '1'
    renderPage()

    const dialog = screen.getByRole('dialog', { name: 'New slot' })
    const startDate = shiftDateKey(todayKey(), 1)
    expect(within(dialog).getByLabelText('Start date')).toHaveValue(startDate)
    expect(within(dialog).getByLabelText('Start date')).toHaveAttribute(
      'min',
      shiftDateKey(todayKey(), -7),
    )
    expect(within(dialog).getByLabelText('End date')).toHaveValue(startDate)
    expect(within(dialog).getByLabelText('Start time')).toHaveValue('17:00')
    expect(within(dialog).getByLabelText('End time')).toHaveValue('19:00')
    expect(state.setSearchParams).toHaveBeenCalled()

    await userEvent.clear(within(dialog).getByLabelText('End time'))
    await userEvent.type(within(dialog).getByLabelText('End time'), '16:00')
    expect(
      within(dialog).getByText('End time needs to be after the start time.'),
    ).toBeInTheDocument()

    await userEvent.clear(within(dialog).getByLabelText('End time'))
    await userEvent.type(within(dialog).getByLabelText('End time'), '20:00')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create slot' }))

    expect(state.actions.createSlot).toHaveBeenCalledWith({
      date: startDate,
      endDate: startDate,
      start: '17:00',
      end: '20:00',
    })
    expect(state.slotRefetch).toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'New slot' })).not.toBeInTheDocument()
  })

  it('creates an overnight slot with an end date on the next day', async () => {
    state.searchValue = '1'
    renderPage()

    const dialog = screen.getByRole('dialog', { name: 'New slot' })
    const startDate = shiftDateKey(todayKey(), 1)
    const endDate = shiftDateKey(startDate, 1)

    await userEvent.clear(within(dialog).getByLabelText('Start time'))
    await userEvent.type(within(dialog).getByLabelText('Start time'), '23:00')
    await userEvent.clear(within(dialog).getByLabelText('End time'))
    await userEvent.type(within(dialog).getByLabelText('End time'), '02:00')
    fireEvent.change(within(dialog).getByLabelText('End date'), { target: { value: endDate } })

    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create slot' }))

    expect(state.actions.createSlot).toHaveBeenCalledWith({
      date: startDate,
      endDate,
      start: '23:00',
      end: '02:00',
    })
    expect(screen.queryByRole('dialog', { name: 'New slot' })).not.toBeInTheDocument()
  })

  it('edits a slot so it ends on the next day', async () => {
    const date = shiftDateKey(todayKey(), 1)
    const endDate = shiftDateKey(date, 1)
    renderPage({
      slots: [slot({ id: 'late-slot', date, start: '23:00', end: '23:30' })],
    })

    await userEvent.click(screen.getByRole('button', { name: /23:00–23:30/ }))
    await userEvent.click(detailPanel().getByRole('button', { name: 'Edit slot' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit slot' })
    expect(within(dialog).getByLabelText('Start date')).toHaveValue(date)
    expect(within(dialog).getByLabelText('End date')).toHaveValue(date)
    expect(within(dialog).getByLabelText('Start time')).toHaveValue('23:00')
    expect(within(dialog).getByLabelText('End time')).toHaveValue('23:30')

    fireEvent.change(within(dialog).getByLabelText('End date'), { target: { value: endDate } })
    await userEvent.clear(within(dialog).getByLabelText('End time'))
    await userEvent.type(within(dialog).getByLabelText('End time'), '02:00')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save slot' }))

    expect(state.actions.editSlot).toHaveBeenCalledWith('late-slot', {
      date,
      endDate,
      start: '23:00',
      end: '02:00',
    })
    expect(screen.queryByRole('dialog', { name: 'Edit slot' })).not.toBeInTheDocument()
  })

  it('renders overnight slots under their start date in list, detail and week views', async () => {
    const user = userEvent.setup()
    const date = shiftDateKey(todayKey(), 1)
    const endDate = shiftDateKey(date, 1)
    const overnight = slot({
      id: 'overnight',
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
    expect(panel.getByText(label)).toBeInTheDocument()
    expect(panel.getByText('+1 day')).toBeInTheDocument()
    expect(panel.getByText(
      `${getDateParts(date).longDate} → ${getDateParts(endDate).longDate}`,
    )).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Week' }))
    const startColumn = screen.getByRole('region', { name: getDateParts(date).longDate })
    expect(within(startColumn).getByRole('button', { name: label })).toBeInTheDocument()
    expect(within(startColumn).getByText('+1 day')).toBeInTheDocument()
  })

  it('shows only the allowed activity actions and the exact confirmation copy', async () => {
    renderPage({
      slots: [
        slot({
          activities: [
            activity({ id: 'open', title: 'Open idea', status: 'Open' }),
            activity({ id: 'confirmed', title: 'Confirmed idea', status: 'Confirmed' }),
            activity({ id: 'closed', title: 'Closed idea', status: 'Closed' }),
            activity({ id: 'cancelled', title: 'Cancelled idea', status: 'Cancelled' }),
          ],
        }),
      ],
    })

    await userEvent.click(screen.getByRole('button', { name: /17:00–19:00/ }))
    expect(screen.queryByRole('dialog', { name: 'Slot detail' })).not.toBeInTheDocument()
    const panel = detailPanel()

    const openCard = panel.getByText('Open idea').closest('article') as HTMLElement
    expect(within(openCard).getByRole('button', { name: 'Confirm' })).toBeInTheDocument()
    expect(within(openCard).getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(within(openCard).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()

    const confirmedCard = panel.getByText('Confirmed idea').closest('article') as HTMLElement
    expect(within(confirmedCard).getByRole('button', { name: 'Close activity' })).toBeInTheDocument()
    expect(within(confirmedCard).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(within(confirmedCard).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()

    const closedCard = panel.getByText('Closed idea').closest('article') as HTMLElement
    expect(within(closedCard).getByRole('button', { name: 'Reopen activity' })).toBeInTheDocument()
    expect(within(closedCard).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()

    const cancelledCard = panel.getByText('Cancelled idea').closest('article') as HTMLElement
    for (const label of ['Confirm', 'Edit', 'Cancel', 'Close activity', 'Reopen activity']) {
      expect(within(cancelledCard).queryByRole('button', { name: label })).not.toBeInTheDocument()
    }
    expect(cancelledCard).toHaveClass('is-muted')

    await userEvent.click(within(openCard).getByRole('button', { name: 'Confirm' }))
    expect(screen.getByRole('dialog', { name: 'Make it a plan?' })).toHaveTextContent(
      'Confirming this activity will also confirm the slot and cancel ALL other activities in this slot. Everyone can still express interest in the confirmed activity.',
    )
    expect(screen.getByRole('button', { name: 'Confirm activity' })).toBeInTheDocument()
  })

  it('uses the exact copy for close, reopen, cancel activity and cancel slot dialogs', async () => {
    renderPage({
      slots: [
        slot({
          activities: [
            activity({ id: 'confirmed', title: 'Confirmed idea', status: 'Confirmed' }),
            activity({ id: 'closed', title: 'Closed idea', status: 'Closed' }),
          ],
        }),
      ],
    })
    await userEvent.click(screen.getByRole('button', { name: /17:00–19:00/ }))
    const panel = detailPanel()

    const confirmedCard = panel.getByText('Confirmed idea').closest('article') as HTMLElement
    await userEvent.click(within(confirmedCard).getByRole('button', { name: 'Close activity' }))
    expect(screen.getByRole('dialog', { name: 'Close this activity?' })).toHaveTextContent(
      'This will also close the slot. Only people already interested will be able to see it, and no new participants can join.',
    )
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Close this activity?' })).getByRole('button', {
        name: 'Cancel',
      }),
    )

    const closedCard = panel.getByText('Closed idea').closest('article') as HTMLElement
    await userEvent.click(within(closedCard).getByRole('button', { name: 'Reopen activity' }))
    expect(screen.getByRole('dialog', { name: 'Reopen this activity?' })).toHaveTextContent(
      'The activity and slot will return to Confirmed. New participants will be able to join again.',
    )
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Reopen this activity?' })).getByRole('button', {
        name: 'Cancel',
      }),
    )

    await userEvent.click(within(confirmedCard).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('dialog', { name: 'Cancel this activity?' })).toHaveTextContent(
      'This activity will be cancelled and no longer appear to visitors.',
    )
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Cancel this activity?' })).getByRole('button', {
        name: 'Cancel',
      }),
    )

    await userEvent.click(panel.getByRole('button', { name: 'Cancel slot' }))
    expect(screen.getByRole('dialog', { name: 'Cancel this slot?' })).toHaveTextContent(
      'Cancelling this slot will cancel all of its activities. Visitors will no longer see it.',
    )
    const slotDialog = screen.getByRole('dialog', { name: 'Cancel this slot?' })
    expect(within(slotDialog).getByRole('button', { name: 'Cancel slot' })).toHaveClass(
      'button--danger',
    )
  })

  it('loads interested people only when expanded and renders names without other fields', async () => {
    renderPage({ slots: [slot({ activities: [activity({ interestedCount: 2 })] })] })
    state.interestedQuery.mockImplementation((_id: string, enabled: boolean) => ({
      data: enabled
        ? [
            { id: 'person-1', firstName: 'Sam', lastName: 'Rivera' },
            { id: 'person-2', firstName: 'Jamie', lastName: 'Chen' },
          ]
        : [],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }))

    await userEvent.click(screen.getByRole('button', { name: /17:00–19:00/ }))
    const panel = detailPanel()
    expect(state.interestedQuery).toHaveBeenCalledWith('activity-1', false)
    const toggle = panel.getByRole('button', { name: 'Interested people (2)' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle)
    expect(state.interestedQuery).toHaveBeenCalledWith('activity-1', true)
    const expanded = panel.getByRole('button', { name: 'Interested people (2)' })
    expect(expanded).toHaveAttribute('aria-expanded', 'true')
    expect(panel.getByText('Sam Rivera')).toBeInTheDocument()
    expect(panel.getByText('Jamie Chen')).toBeInTheDocument()

    const trueCalls = state.interestedQuery.mock.calls.filter((call) => call[1] === true)
    await userEvent.click(expanded)
    expect(state.interestedQuery.mock.calls.filter((call) => call[1] === true)).toHaveLength(
      trueCalls.length,
    )
  })

  it('blocks and unblocks visitors with the required dialog and toast copy', async () => {
    renderPage({
      visitors: [visitor(), visitor({ id: 'visitor-2', firstName: 'Jamie', lastName: 'Chen', accessId: 'access-2', blocked: true })],
    })
    const section = screen.getByRole('region', { name: 'Your calendar visitors' })

    await userEvent.click(within(section).getByRole('button', { name: 'Block' }))
    const dialog = screen.getByRole('dialog', { name: 'Block Sam?' })
    expect(dialog).toHaveTextContent(
      "Sam Rivera will no longer have access to your calendar. This is silent — they won't be notified. You can unblock them anytime.",
    )
    expect(within(dialog).getByRole('button', { name: 'Block visitor' })).toHaveClass('button--danger')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Block visitor' }))
    expect(state.actions.updateAccess).toHaveBeenCalledWith({
      id: 'access-1',
      blocked: true,
      firstName: 'Sam',
    })

    await userEvent.click(within(section).getByRole('button', { name: 'Unblock' }))
    expect(state.actions.updateAccess).toHaveBeenCalledWith({
      id: 'access-2',
      blocked: false,
      firstName: 'Jamie',
    })
    expect(state.showToast).toHaveBeenCalledWith('Jamie Chen has been unblocked.')
  })

  it('opens the large detail sheet only on narrow screens', async () => {
    setMobileViewport(true)
    renderPage({ slots: [slot({ activities: [activity()] })] })
    await userEvent.click(screen.getByRole('button', { name: /17:00–19:00/ }))
    expect(screen.getByRole('dialog', { name: 'Slot detail' })).toBeInTheDocument()

    cleanup()
    setMobileViewport(false)
    renderPage({ slots: [slot({ activities: [activity()] })] })
    await userEvent.click(screen.getByRole('button', { name: /17:00–19:00/ }))
    expect(screen.queryByRole('dialog', { name: 'Slot detail' })).not.toBeInTheDocument()
  })

  it('keeps closed and cancelled slots read-only at slot level', async () => {
    renderPage({
      slots: [
        slot({
          id: 'closed-slot',
          status: 'Closed',
          activities: [activity({ status: 'Confirmed', title: 'Confirmed idea' })],
        }),
        slot({
          id: 'cancelled-slot',
          status: 'Cancelled',
          date: shiftDateKey(todayKey(), 2),
          activities: [activity({ status: 'Open', title: 'Cancelled idea' })],
        }),
      ],
    })

    const rows = screen.getAllByRole('button', { name: /17:00–19:00/ })
    await userEvent.click(rows[0])
    let panel = detailPanel()
    expect(panel.queryByRole('button', { name: 'Edit slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Cancel slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Add an activity' })).not.toBeInTheDocument()
    expect(panel.getByRole('button', { name: 'Reopen activity' })).toBeInTheDocument()

    cleanup()
    renderPage({
      slots: [
        slot({
          id: 'cancelled-slot',
          status: 'Cancelled',
          activities: [activity({ status: 'Open', title: 'Cancelled idea' })],
        }),
      ],
    })
    await userEvent.click(screen.getByRole('button', { name: /17:00–19:00/ }))
    panel = detailPanel()
    expect(panel.queryByRole('button', { name: 'Edit slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Cancel slot' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Add an activity' })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
  })

  it('shows the year beside the week range in both views', async () => {
    const user = userEvent.setup()
    const year = String(new Date().getFullYear())

    renderPage({ slots: [slot()] })
    expect(screen.getByText(year)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(screen.getByText(year)).toBeInTheDocument()
  })

  it('navigates between weeks and places slots on the correct weekday', async () => {
    const user = userEvent.setup()
    const weekStart = weekDateKeys(todayKey())[0]
    const previousDate = shiftDateKey(weekStart, -1)
    const nextDate = shiftDateKey(weekStart, 7)

    renderPage({
      slots: [
        slot({
          id: 'previous',
          date: previousDate,
          start: '08:00',
          end: '09:00',
          activities: [activity()],
        }),
        slot({
          id: 'next',
          date: nextDate,
          start: '13:00',
          end: '14:00',
          activities: [activity({ id: 'activity-next', title: 'Next week plan' })],
        }),
      ],
    })

    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(screen.queryByText('08:00–09:00')).not.toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Previous week' }))
    const previousColumn = screen.getByRole('region', { name: getDateParts(previousDate).longDate })
    expect(within(previousColumn).getByText('08:00–09:00')).toBeInTheDocument()

    await user.click(within(previousColumn).getByRole('button', { name: '08:00–09:00' }))
    expect(detailPanel().getByText('Coffee with Sam')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next week' }))
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    const nextColumn = screen.getByRole('region', { name: getDateParts(nextDate).longDate })
    expect(within(nextColumn).getByText('13:00–14:00')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '08:00–09:00' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'This week' }))
    expect(screen.queryByRole('button', { name: '13:00–14:00' })).not.toBeInTheDocument()
  })

  it('highlights and filters a selected day inside the week grid', async () => {
    const user = userEvent.setup()
    const weekStart = weekDateKeys(todayKey())[0]
    const firstDay = weekStart
    const secondDay = shiftDateKey(weekStart, 1)

    renderPage({
      slots: [
        slot({ id: 'first', date: firstDay, start: '08:00', end: '09:00' }),
        slot({ id: 'second', date: secondDay, start: '13:00', end: '14:00' }),
      ],
    })

    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(screen.getByText('08:00–09:00')).toBeInTheDocument()
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: getDateParts(firstDay).longDate }))
    const selectedColumn = screen.getByRole('region', { name: getDateParts(firstDay).longDate })
    expect(selectedColumn).toHaveClass('is-selected')
    expect(within(selectedColumn).getByText('08:00–09:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show all dates' }))
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
  })

  it('shows loading and retry states', async () => {
    renderPage({ slotsPending: true, calendarPending: true })
    expect(screen.getByRole('status', { name: 'Loading slots' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Loading visitors' })).toBeInTheDocument()

    cleanup()
    renderPage({ slotsError: true, calendarError: true })
    await userEvent.click(screen.getAllByRole('button', { name: 'Retry' })[1])
    expect(state.slotRefetch).toHaveBeenCalled()
    expect(screen.getByText('Couldn’t load your private link.')).toBeInTheDocument()
  })

  it('filters own slots by category and restores them with All', async () => {
    const user = userEvent.setup()
    renderPage({
      slots: [
        slot({
          id: 'coffee',
          start: '09:00',
          end: '10:00',
          activities: [activity({ id: 'a-coffee', category: 'coffee' })],
        }),
        slot({
          id: 'hike',
          start: '13:00',
          end: '14:00',
          activities: [activity({ id: 'a-hike', category: 'hiking' })],
        }),
      ],
    })

    const category = filterSelect('Category')
    expect(category).toHaveValue(allSlotFilters)
    await user.selectOptions(category, 'coffee')

    expect(category).toHaveValue('coffee')
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('1')

    await user.selectOptions(category, allSlotFilters)
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('2')
  })

  it('filters own slots by status, including Cancelled', async () => {
    const user = userEvent.setup()
    renderPage({
      slots: [
        slot({ id: 'open', start: '09:00', end: '10:00', status: 'Open' }),
        slot({ id: 'confirmed', start: '11:00', end: '12:00', status: 'Confirmed' }),
        slot({ id: 'cancelled', start: '15:00', end: '16:00', status: 'Cancelled' }),
      ],
    })

    const status = filterSelect('Status')
    expect(screen.getByText('15:00–16:00')).toBeInTheDocument()
    await user.selectOptions(status, 'Cancelled')
    expect(status).toHaveValue('Cancelled')
    expect(screen.getByText('15:00–16:00')).toBeInTheDocument()
    expect(screen.queryByText('09:00–10:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('1')

    await user.selectOptions(status, 'Confirmed')
    expect(screen.getByText('11:00–12:00')).toBeInTheDocument()
    expect(screen.queryByText('15:00–16:00')).not.toBeInTheDocument()
  })

  it('shows a filter-specific empty state when no slots match', async () => {
    const user = userEvent.setup()
    renderPage({ slots: [slot({ id: 'open', start: '09:00', end: '10:00' })] })

    await user.selectOptions(filterSelect('Status'), 'Closed')

    expect(screen.getByText('No slots match these filters. Try clearing your filters.')).toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('0')

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
  })

  it('offers only the current user as an owner and never exposes other users slots', async () => {
    const user = userEvent.setup()
    renderPage({
      slots: [
        slot({ id: 'mine', start: '09:00', end: '10:00' }),
        slot({
          id: 'theirs',
          ownerId: 'someone-else',
          ownerName: 'Other Person',
          start: '13:00',
          end: '14:00',
        }),
      ],
    })

    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()

    const owners = filterSelect('Owner')
    expect(within(owners).getByRole('option', { name: 'You' })).toBeInTheDocument()
    expect(within(owners).queryByRole('option', { name: /Other Person/ })).not.toBeInTheDocument()

    await user.selectOptions(owners, 'owner')
    expect(owners).toHaveValue('owner')
    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()
  })

  it('combines category, status and day filters and clears them together', async () => {
    const user = userEvent.setup()
    const first = weekDateKeys(todayKey())[0]
    const second = shiftDateKey(first, 1)
    renderPage({
      slots: [
        slot({
          id: 'a',
          date: first,
          start: '09:00',
          end: '10:00',
          status: 'Open',
          activities: [activity({ id: 'a1', category: 'coffee' })],
        }),
        slot({
          id: 'b',
          date: first,
          start: '11:00',
          end: '12:00',
          status: 'Confirmed',
          activities: [activity({ id: 'b1', category: 'hiking' })],
        }),
        slot({
          id: 'c',
          date: second,
          start: '13:00',
          end: '14:00',
          status: 'Open',
          activities: [activity({ id: 'c1', category: 'hiking' })],
        }),
      ],
    })

    await user.selectOptions(filterSelect('Category'), 'coffee')
    await user.selectOptions(filterSelect('Status'), 'Open')

    expect(screen.getByText('09:00–10:00')).toBeInTheDocument()
    expect(screen.queryByText('11:00–12:00')).not.toBeInTheDocument()
    expect(screen.queryByText('13:00–14:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('1')

    await user.click(screen.getByRole('button', { name: getDateParts(second).longDate }))
    expect(screen.getByText('Nothing on this day.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('13:00–14:00')).toBeInTheDocument()
    expect(screen.queryByText('09:00–10:00')).not.toBeInTheDocument()
    expect(slotCount()).toHaveTextContent('3')
    expect(filterSelect('Category')).toHaveValue(allSlotFilters)
    expect(filterSelect('Status')).toHaveValue(allSlotFilters)
    expect(filterSelect('Owner')).toHaveValue(allSlotFilters)
  })

  it('applies filters in week view without moving overnight slots off their start date', async () => {
    const user = userEvent.setup()
    const date = weekDateKeys(todayKey())[0]
    const overnight = slot({
      id: 'overnight',
      date,
      endDate: shiftDateKey(date, 1),
      start: '23:00',
      end: '02:00',
      status: 'Open',
      activities: [activity({ id: 'overnight-activity', category: 'coffee' })],
    })
    const other = slot({
      id: 'other',
      date,
      start: '08:00',
      end: '09:00',
      status: 'Closed',
      activities: [activity({ id: 'other-activity', category: 'hiking' })],
    })
    renderPage({ slots: [overnight, other] })

    await user.click(screen.getByRole('button', { name: 'Week' }))
    await user.selectOptions(filterSelect('Status'), 'Open')

    const column = screen.getByRole('region', { name: getDateParts(date).longDate })
    expect(within(column).getByRole('button', { name: formatSlotTime(overnight) })).toBeInTheDocument()
    expect(within(column).getByText('+1 day')).toBeInTheDocument()
    expect(within(column).queryByRole('button', { name: '08:00–09:00' })).not.toBeInTheDocument()
  })
})
