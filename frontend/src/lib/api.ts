import type {
  Activity,
  ActivityAction,
  ActivityInput,
  AuthUser,
  CalendarSummary,
  MyCalendar,
  NamedUser,
  Person,
  SharedCalendar,
  SlotInput,
  SlotSummary,
  Status,
  Visitor,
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

const requireRecord = (value: unknown, label: string): Record<string, unknown> => {
  if (!isRecord(value)) throw new ApiError(`The API returned an invalid ${label}.`)
  return value
}

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined

const readRequiredString = (value: unknown, label: string): string => {
  const text = readString(value)
  if (!text) throw new ApiError(`The API returned an invalid ${label}.`)
  return text
}

const readOptionalText = (value: unknown): string => (typeof value === 'string' ? value : '')

const readId = (value: unknown): string | undefined => {
  if (typeof value === 'string' && value.length > 0) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

const readRequiredId = (value: unknown, label: string): string => {
  const id = readId(value)
  if (!id) throw new ApiError(`The API returned an invalid ${label}.`)
  return id
}

const readCount = (value: unknown, label: string): number => {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  throw new ApiError(`The API returned an invalid ${label}.`)
}

const readPerson = (value: unknown): Person => {
  const record = requireRecord(value, 'person')
  return {
    id: readRequiredId(record.id, 'person'),
    name: readRequiredString(record.name, 'person'),
  }
}

const readNamedUser = (value: unknown): NamedUser => {
  const record = requireRecord(value, 'person')
  return {
    id: readRequiredId(record.id, 'person'),
    firstName: readRequiredString(record.first_name, 'person'),
    lastName: readOptionalText(record.last_name),
  }
}

const readVisitor = (value: unknown): Visitor => {
  const record = requireRecord(value, 'visitor')
  const user = readNamedUser(record.user)
  return {
    ...user,
    accessId: readRequiredId(record.id, 'visitor'),
    blocked: typeof record.blocked === 'boolean' ? record.blocked : false,
  }
}

const readStatus = (value: unknown): Status => {
  const status = statuses.find((candidate) => candidate === value)
  if (!status) throw new ApiError('The API returned an unknown status.')
  return status
}

const readActivity = (value: unknown, slotId: string): Activity => {
  const record = requireRecord(value, 'activity')
  return {
    id: readRequiredId(record.id, 'activity'),
    slotId,
    category: readRequiredString(record.category, 'activity'),
    title: readRequiredString(record.title, 'activity'),
    description: readOptionalText(record.description),
    status: readStatus(record.status),
    interestedCount: readCount(record.interested_count, 'activity'),
  }
}

const jsonHeaders = { 'Content-Type': 'application/json' }

async function requestRaw(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(path, {
      ...init,
      credentials: 'include',
      headers: init.body ? { ...jsonHeaders, ...init.headers } : init.headers,
    })
  } catch {
    throw new ApiError('The API is unavailable right now.')
  }
}

async function readJson<T>(response: Response, message: string): Promise<T> {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    throw new ApiError(message, response.status)
  }
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError(message, response.status)
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await requestRaw(path, init)

  if (!response.ok) {
    throw new ApiError('That request could not be completed.', response.status)
  }
  if (response.status === 204) return undefined as T

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) return undefined as T
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError('That request could not be completed.', response.status)
  }
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const response = await requestRaw('/api/auth/me')

  if (response.status === 401 || response.status === 403) return null
  if (!response.ok) {
    throw new ApiError('Authentication could not be checked.', response.status)
  }
  const raw = await readJson<unknown>(response, 'Authentication returned an unexpected response.')
  return readPerson(raw)
}

export function requestSignUp(input: {
  firstName: string
  lastName: string
  email: string
}): Promise<void> {
  return request<void>('/api/auth/sign-up', {
    method: 'POST',
    body: JSON.stringify({
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
    }),
  })
}

export function requestSignIn(email: string): Promise<void> {
  return request<void>('/api/auth/sign-in', {
    method: 'POST',
    body: JSON.stringify({ email }),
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
  const response = await requestRaw(`/api/calendars/shared/${encodeURIComponent(token)}`)

  if (response.status === 404) return null
  if (!response.ok) {
    throw new ApiError('That calendar could not be loaded.', response.status)
  }
  const raw = await readJson<unknown>(response, 'That calendar could not be loaded.')
  const record = requireRecord(raw, 'calendar')
  return { owner: readPerson(record.owner) }
}

export async function getAccessibleCalendars(): Promise<CalendarSummary[]> {
  const raw = await request<unknown>('/api/calendars')
  if (!Array.isArray(raw)) throw new ApiError('The API returned an invalid calendar list.')

  return raw.map((entry): CalendarSummary => {
    const record = requireRecord(entry, 'calendar')
    return {
      id: readRequiredId(record.id, 'calendar'),
      owner: readPerson(record.owner),
      slotCount: readCount(record.slot_count, 'calendar'),
      shareUrl: readString(record.share_url),
    }
  })
}

export async function getMyCalendar(): Promise<MyCalendar> {
  const raw = await request<unknown>('/api/me/calendar/')
  const record = requireRecord(raw, 'calendar')
  if (!Array.isArray(record.visitors)) {
    throw new ApiError('The API returned an invalid visitor list.')
  }

  return {
    shareUrl: readString(record.share_url),
    visitors: record.visitors.map(readVisitor),
  }
}

export async function getSlots(): Promise<SlotSummary[]> {
  const raw = await request<unknown>('/api/slots/')
  if (!Array.isArray(raw)) throw new ApiError('The API returned an invalid slot list.')

  return raw.map((entry): SlotSummary => {
    const record = requireRecord(entry, 'slot')
    const id = readRequiredId(record.id, 'slot')
    if (!Array.isArray(record.activities)) {
      throw new ApiError('The API returned an invalid slot.')
    }

    return {
      id,
      ownerId: readRequiredId(record.owner_id, 'slot'),
      date: readRequiredString(record.date, 'slot'),
      start: readRequiredString(record.start, 'slot'),
      end: readRequiredString(record.end, 'slot'),
      status: readStatus(record.status),
      activities: record.activities.map((activity) => readActivity(activity, id)),
    }
  })
}

export function createSlot(input: SlotInput): Promise<void> {
  return request<void>('/api/slots/', { method: 'POST', body: JSON.stringify(input) })
}

export function updateSlot(id: string, input: SlotInput): Promise<void> {
  return request<void>(`/api/slots/${encodeURIComponent(id)}/`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function cancelSlot(id: string): Promise<void> {
  return request<void>(`/api/slots/${encodeURIComponent(id)}/cancel/`, { method: 'DELETE' })
}

export function createActivity(input: ActivityInput): Promise<void> {
  return request<void>('/api/activities/', {
    method: 'POST',
    body: JSON.stringify({
      slot_id: input.slotId,
      category: input.category,
      title: input.title,
      description: input.description,
    }),
  })
}

export function updateActivity(id: string, input: Partial<ActivityInput>): Promise<void> {
  const { slotId, ...rest } = input
  const body = slotId === undefined ? rest : { ...rest, slot_id: slotId }
  return request<void>(`/api/activities/${encodeURIComponent(id)}/`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export function setActivityStatus(id: string, action: ActivityAction): Promise<void> {
  return request<void>(`/api/activities/${encodeURIComponent(id)}/${action}/`, {
    method: 'POST',
  })
}

export async function getInterestedUsers(activityId: string): Promise<NamedUser[]> {
  const raw = await request<unknown>(
    `/api/activities/${encodeURIComponent(activityId)}/interested/`,
  )
  if (!Array.isArray(raw)) {
    throw new ApiError('The API returned an invalid interested-user list.')
  }
  return raw.map(readNamedUser)
}

export function updateAccess(accessId: string, blocked: boolean): Promise<void> {
  return request<void>(`/api/access/${encodeURIComponent(accessId)}/`, {
    method: 'PATCH',
    body: JSON.stringify({ blocked }),
  })
}
