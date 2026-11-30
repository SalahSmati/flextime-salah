import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  createSlot,
  getAccessibleCalendars,
  getOtherCalendars,
  getSlots,
  updateSlot,
  verifySignInToken,
} from './api'

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

const emptyResponse = () => new Response(null, { status: 204 })

const rawSlot = {
  id: 'slot-1',
  owner_id: 'owner-1',
  start_datetime: '2026-11-30T23:00:00Z',
  end_datetime: '2026-12-01T02:00:00Z',
  status: 'open',
  activities: [],
}

describe('slot API date mapping', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(emptyResponse())
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends the end date from the input when creating a slot', async () => {
    await createSlot({
      date: '2026-11-30',
      endDate: '2026-12-01',
      start: '23:00',
      end: '02:00',
    })

    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/slots/'))
    expect(call).toBeDefined()
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      start_datetime: '2026-11-30T23:00:00Z',
      end_datetime: '2026-12-01T02:00:00Z',
    })
  })

  it('sends the end date from the input when editing a slot', async () => {
    await updateSlot('slot-1', {
      date: '2026-11-30',
      endDate: '2026-12-01',
      start: '23:00',
      end: '02:00',
    })

    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/slots/slot-1/'))
    expect(call).toBeDefined()
    expect(call?.[1]?.method).toBe('PATCH')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      start_datetime: '2026-11-30T23:00:00Z',
      end_datetime: '2026-12-01T02:00:00Z',
    })
  })

  it('derives the end date from end_datetime and falls back for legacy slots', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/auth/csrf/')) return emptyResponse()
      return jsonResponse([
        rawSlot,
        { ...rawSlot, id: 'slot-2', end_datetime: '2026-11-30T21:00:00Z' },
      ])
    })

    const slots = await getSlots()

    expect(slots[0]).toMatchObject({
      date: '2026-11-30',
      endDate: '2026-12-01',
      start: '23:00',
      end: '02:00',
    })
    expect(slots[1].endDate).toBe('2026-11-30')
  })
})

describe('accessible calendar parsing', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads the self-calendar marker', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse([
        {
          calendar_id: 'cal-me',
          creator: { id: 'me', first_name: 'Me', last_name: 'User' },
          owner: { id: 'me', first_name: 'Me', last_name: 'User' },
          slot_count: 2,
          is_self: true,
        },
      ]),
    )

    const [calendar] = await getAccessibleCalendars()

    expect(calendar.isSelf).toBe(true)
    expect(calendar.accessId).toBeUndefined()
    expect(calendar.owner).toEqual({ id: 'me', name: 'Me User' })
  })

  it('combines active and archived calendars for the other calendars page', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes('/calendars/archived/')) {
        return jsonResponse([
          {
            calendar_id: 'cal-archived',
            creator: { id: 'owner-2', first_name: 'Lee', last_name: 'Chen' },
            slot_count: 1,
            access_id: 2,
            archived_by_visitor: true,
          },
        ])
      }
      return jsonResponse([
        {
          calendar_id: 'cal-active',
          creator: { id: 'owner-1', first_name: 'Sam', last_name: 'Rivera' },
          slot_count: 2,
          access_id: 1,
          archived_by_visitor: false,
        },
      ])
    })

    const calendars = await getOtherCalendars()

    expect(calendars.map((calendar) => calendar.owner.name)).toEqual(['Sam Rivera', 'Lee Chen'])
    expect(calendars[0].archivedByVisitor).toBe(false)
    expect(calendars[1].archivedByVisitor).toBe(true)
  })
})

describe('verifySignInToken validation', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(emptyResponse())
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each(['', '   ', undefined, null])('rejects a blank token (%s)', async (token) => {
    await expect(verifySignInToken(token as string)).rejects.toBeInstanceOf(ApiError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('trims the token before sending it', async () => {
    await verifySignInToken('  token-123  ')

    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/verify'))
    expect(call).toBeDefined()
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ token: 'token-123' })
  })
})
