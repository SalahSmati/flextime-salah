import type {
  AuthUser,
  CalendarSummary,
  Person,
  SharedCalendar,
  SlotSummary,
  Status,
} from './types'


export class ApiError extends Error {
  readonly status: number | undefined

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const statuses: Status[] = ['Open', 'Confirmed', 'Closed', 'Cancelled']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined

const readId = (value: unknown): string | undefined => {
  if (typeof value === 'string' && value.length > 0) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

const readName = (value: unknown): string | undefined => {
  if (!isRecord(value)) return undefined
  const direct = readString(value.name) ?? readString(value.display_name)
  if (direct) return direct
  const first = readString(value.first_name) ?? readString(value.firstName)
  const last = readString(value.last_name) ?? readString(value.lastName)
  const joined = [first, last].filter(Boolean).join(' ').trim()
  return joined || undefined
}

const readPerson = (value: unknown): Person => {
  const id = readId(isRecord(value) ? value.id ?? value.pk : undefined)
  const name = readName(value)
  if (!id || !name) throw new ApiError('The API returned an incomplete person.')
  return {
    id,
    name,
    color: isRecord(value) ? readString(value.color) : undefined,
  }
}

const readStatus = (value: unknown): Status => {
  const status = statuses.find((candidate) => candidate === value)
  if (!status) throw new ApiError('The API returned an unknown status.')
  return status
}

const jsonHeaders = { 'Content-Type': 'application/json' }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      ...init,
      credentials: 'include',
      headers: init.body ? { ...jsonHeaders, ...init.headers } : init.headers,
    })
  } catch {
    throw new ApiError('The API is unavailable right now.')
  }

  if (!response.ok) {
    throw new ApiError('That request could not be completed.', response.status)
  }
  if (response.status === 204) return undefined as T
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) return undefined as T
  return (await response.json()) as T
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  let response: Response
  try {
    response = await fetch('/api/auth/me', { credentials: 'include' })
  } catch {
    throw new ApiError('The API is unavailable right now.')
  }

  if (response.status === 401 || response.status === 403) return null
  if (!response.ok) {
    throw new ApiError('Authentication could not be checked.', response.status)
  }
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    throw new ApiError('Authentication returned an unexpected response.', response.status)
  }
  const raw: unknown = await response.json()
  const person = readPerson(raw)
  return person
}

export function requestSignIn(email: string): Promise<void> {
  return request<void>('/api/auth/sign-in', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export function requestSignUp(input: {
  firstName: string
  lastName: string
  email: string
}): Promise<void> {
  return request<void>('/api/auth/sign-up', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function verifySignInToken(token: string): Promise<void> {
  return request<void>('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function requestSignOut(): Promise<void> {
  return request<void>('/api/auth/sign-out', { method: 'POST' })
}

export async function getSharedCalendar(token: string): Promise<SharedCalendar | null> {
  let response: Response
  try {
    response = await fetch(`/api/calendars/shared/${encodeURIComponent(token)}`, {
      credentials: 'include',
    })
  } catch {
    throw new ApiError('The API is unavailable right now.')
  }
  if (response.status === 404) return null
  if (!response.ok) {
    throw new ApiError('That calendar could not be loaded.', response.status)
  }
  const raw: unknown = await response.json()
  if (!isRecord(raw)) throw new ApiError('That calendar could not be loaded.')
  return { owner: readPerson(raw.owner ?? raw.user) }
}

export async function getAccessibleCalendars(): Promise<CalendarSummary[]> {
  const raw = await request<unknown>('/api/calendars')
  if (!Array.isArray(raw)) return []
  return raw.map((entry): CalendarSummary => {
    if (!isRecord(entry)) throw new ApiError('The API returned an invalid calendar.')
    const id = readId(entry.id ?? entry.pk)
    if (!id) throw new ApiError('The API returned an invalid calendar.')
    const slotCount = entry.slot_count ?? entry.slots_count
    return {
      id,
      owner: readPerson(entry.owner ?? entry.user),
      slotCount: typeof slotCount === 'number' && slotCount >= 0 ? slotCount : 0,
      shareUrl: readString(entry.share_url ?? entry.url),
    }
  })
}

export async function getSlots(): Promise<SlotSummary[]> {
  const raw = await request<unknown>('/api/slots')
  if (!Array.isArray(raw)) return []
  return raw.map((entry): SlotSummary => {
    if (!isRecord(entry)) throw new ApiError('The API returned an invalid slot.')
    const id = readId(entry.id ?? entry.pk)
    const ownerId = readId(entry.owner ?? entry.owner_id ?? entry.user)
    const date = readString(entry.date ?? entry.start_date)
    const start = readString(entry.start ?? entry.start_time)
    const end = readString(entry.end ?? entry.end_time)
    if (!id || !ownerId || !date || !start || !end) {
      throw new ApiError('The API returned an invalid slot.')
    }
    return { id, ownerId, date, start, end, status: readStatus(entry.status) }
  })
}
