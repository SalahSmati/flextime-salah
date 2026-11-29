import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarSummary } from '../lib/types'

const { listMock, showToast, reloadMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  showToast: vi.fn(),
  reloadMock: vi.fn(),
}))

vi.mock('react-router-dom', () => ({
  useOutletContext: () => ({ showToast, openNewSlot: vi.fn() }),
}))

vi.mock('../lib/use-api-list', () => ({
  useApiList: () => listMock(),
}))

import { CalendarsPage } from './CalendarsPage'

const shareUrl = 'https://flextime.test/calendar/token-abc'

function calendar(overrides: Partial<CalendarSummary> = {}): CalendarSummary {
  return {
    id: 'cal-1',
    owner: { id: 'user-1', name: 'Sam Rivera' },
    slotCount: 3,
    shareUrl,
    ...overrides,
  }
}

type ListResult = {
  items: CalendarSummary[]
  loading: boolean
  error: boolean
  reload: () => void
}

function result(overrides: Partial<ListResult> = {}): ListResult {
  return {
    items: [],
    loading: false,
    error: false,
    reload: reloadMock,
    ...overrides,
  }
}

describe('CalendarsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(cleanup)

  it('shows owner, availability, share link, and actions for each calendar', () => {
    listMock.mockReturnValue(
      result({
        items: [
          calendar(),
          calendar({
            id: 'cal-2',
            owner: { id: 'user-2', name: 'Jamie Chen' },
            slotCount: 0,
            shareUrl: undefined,
          }),
        ],
      }),
    )

    render(<CalendarsPage />)

    expect(screen.getByRole('heading', { level: 3, name: 'Sam Rivera' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Jamie Chen' })).toBeInTheDocument()
    expect(screen.getByText('3 upcoming slots')).toBeInTheDocument()
    expect(screen.getByText('No upcoming slots')).toBeInTheDocument()
    expect(screen.getByText('flextime.test/calendar/token-abc')).toBeInTheDocument()

    expect(
      screen.getByRole('link', { name: 'Open Sam Rivera’s calendar' }),
    ).toHaveAttribute('href', shareUrl)
    expect(
      screen.getByRole('button', { name: 'Copy link to Sam Rivera’s calendar' }),
    ).toBeInTheDocument()
    // No share URL means no actionable affordance is rendered.
    expect(screen.queryByRole('link', { name: /Open Jamie/ })).not.toBeInTheDocument()
  })

  it('copies the private link and reports success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    listMock.mockReturnValue(result({ items: [calendar()] }))

    render(<CalendarsPage />)
    await userEvent.click(screen.getByRole('button', { name: 'Copy link to Sam Rivera’s calendar' }))

    expect(writeText).toHaveBeenCalledWith(shareUrl)
    expect(showToast).toHaveBeenCalledWith('Private link copied. Send it to your people!')
  })

  it('shows a loading status while calendars are fetched', () => {
    listMock.mockReturnValue(result({ loading: true }))

    render(<CalendarsPage />)

    expect(screen.getByRole('status', { name: 'Loading calendars' })).toBeInTheDocument()
  })

  it('shows a retry action when calendars cannot be loaded', async () => {
    listMock.mockReturnValue(result({ error: true }))

    render(<CalendarsPage />)

    expect(screen.getByText('Couldn’t load your calendars.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(reloadMock).toHaveBeenCalledTimes(1)
  })

  it('explains the empty state', () => {
    listMock.mockReturnValue(result())

    render(<CalendarsPage />)

    expect(screen.getByText('No calendars shared with you yet.')).toBeInTheDocument()
    expect(
      screen.getByText('Open a private link from a friend and their calendar will appear here.'),
    ).toBeInTheDocument()
  })
})
