import { calendarShareUrl, calendarSlugFromName } from './calendar-link'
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

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1'
const CSRF_COOKIE_NAME = 'csrftoken'
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export class ApiError extends Error {
  readonly status: number | undefined

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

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
  // v1 owner/creator/visitor shape: {id, first_name, last_name}
  const first = readString(record.first_name) ?? readString(record.firstName)
  const last = readString(record.last_name) ?? readString(record.lastName)
  const name = readString(record.name) ?? [first, last].filter(Boolean).join(' ')
  return {
    id: readRequiredId(record.id, 'person'),
    name: readRequiredString(name, 'person'),
  }
}

const readNamedUser = (value: unknown): NamedUser => {
  const record = requireRecord(value, 'person')
  return {
    id: readRequiredId(record.id, 'person'),
    firstName: readRequiredString(record.first_name ?? record.firstName, 'person'),
    lastName: readOptionalText(record.last_name ?? record.lastName),
  }
}

const readVisitor = (value: unknown): Visitor => {
  const record = requireRecord(value, 'visitor')
  const user = readNamedUser(record.visitor ?? record.user ?? record)
  return {
    ...user,
    accessId: readRequiredId(record.id ?? record.accessId, 'visitor'),
    blocked: typeof record.blocked === 'boolean' ? record.blocked : Boolean(record.blocked_by_creator),
  }
}

const statusMap: Record<string, Status> = {
  open: 'Open',
  confirmed: 'Confirmed',
  closed: 'Closed',
  cancelled: 'Cancelled',
  Open: 'Open',
  Confirmed: 'Confirmed',
  Closed: 'Closed',
  Cancelled: 'Cancelled',
}

const readStatus = (value: unknown): Status => {
  const status = typeof value === 'string' ? statusMap[value] : undefined
  if (!status) throw new ApiError('The API returned an unknown status.')
  return status
}

const toIsoDate = (iso: string): string => iso.slice(0, 10)
const toHm = (iso: string): string => {
  const d = new Date(iso)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

const readActivity = (value: unknown, slotId: string): Activity => {
  const record = requireRecord(value, 'activity')
  const interestedRaw = record.interested_users ?? record.interestedUsers
  return {
    id: readRequiredId(record.id, 'activity'),
    slotId: readId(record.slotId ?? record.slot) ?? slotId,
    category: readRequiredString(record.category, 'activity'),
    title: readRequiredString(record.title, 'activity'),
    description: readOptionalText(record.description),
    status: readStatus(record.status),
    interestedCount: readCount(record.interestedCount ?? record.interested_count ?? 0, 'activity'),
    viewerInterested:
      typeof record.viewer_interested === 'boolean'
        ? record.viewer_interested
        : typeof record.viewerInterested === 'boolean'
          ? record.viewerInterested
          : false,
    interestedUsers: Array.isArray(interestedRaw)
      ? interestedRaw.map(readNamedUser)
      : undefined,
  }
}

const readSlot = (value: unknown): SlotSummary => {
  const record = requireRecord(value, 'slot')
  const id = readRequiredId(record.id, 'slot')
  const startIso = readString(record.start_datetime) ?? readString(record.startDatetime)
  const endIso = readString(record.end_datetime) ?? readString(record.endDatetime)
  const date = readString(record.date) ?? (startIso ? toIsoDate(startIso) : undefined)
  const start = readString(record.start) ?? (startIso ? toHm(startIso) : undefined)
  const end = readString(record.end) ?? (endIso ? toHm(endIso) : undefined)
  const endDate =
    readString(record.endDate) ??
    readString(record.end_date) ??
    (endIso ? toIsoDate(endIso) : undefined) ??
    date
  const activitiesRaw = Array.isArray(record.activities) ? record.activities : []
  return {
    id,
    ownerId: readRequiredId(record.ownerId ?? record.owner_id ?? record.owner, 'slot'),
    ownerName: readString(record.owner_name ?? record.ownerName) ?? undefined,
    date: readRequiredString(date, 'slot'),
    start: readRequiredString(start, 'slot'),
    endDate: readRequiredString(endDate, 'slot'),
    end: readRequiredString(end, 'slot'),
    status: readStatus(record.status),
    activities: activitiesRaw.map((activity) => readActivity(activity, id)),
  }
}

const readCsrfToken = (): string | undefined => {
  if (typeof document === 'undefined') return undefined
  const prefix = `${CSRF_COOKIE_NAME}=`
  const entry = document.cookie.split('; ').find((part) => part.startsWith(prefix))
  if (!entry) return undefined
  return decodeURIComponent(entry.slice(prefix.length))
}

let csrfCookieRequest: Promise<void> | null = null

const ensureCsrfCookie = async (): Promise<void> => {
  if (typeof document === 'undefined' || readCsrfToken()) return
  if (!csrfCookieRequest) {
    csrfCookieRequest = fetch(`${API_BASE}/auth/csrf/`, { credentials: 'include' })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        csrfCookieRequest = null
      })
  }
  await csrfCookieRequest
}

async function requestRaw(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const csrfToken = readCsrfToken()
  if (init.body && csrfToken && !headers.has('X-CSRFToken')) headers.set('X-CSRFToken', csrfToken)
  try {
    return await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers,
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
  if (init.method && UNSAFE_METHODS.has(init.method.toUpperCase())) await ensureCsrfCookie()
  const response = await requestRaw(path, init)

  if (!response.ok) {
    const body = await readJson<Record<string, unknown>>(response, 'That request could not be completed.').catch(() => null)
    const detail = body && typeof body.detail === 'string' ? body.detail : 'That request could not be completed.'
    throw new ApiError(detail, response.status)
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
  const response = await requestRaw('/auth/me')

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
  return request<void>('/auth/sign-up', {
    method: 'POST',
    body: JSON.stringify({
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
    }),
  })
}

export function requestSignIn(email: string): Promise<void> {
  return request<void>('/auth/sign-in', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function verifySignInToken(token: string): Promise<void> {
  if (typeof token !== 'string' || !token.trim()) {
    throw new ApiError('Sign-in link is missing its token.', 400)
  }
  await request<void>('/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ token: token.trim() }),
  })
}

export function requestSignOut(): Promise<void> {
  return request<void>('/auth/sign-out', { method: 'POST' })
}

export async function getSharedCalendar(token: string): Promise<SharedCalendar | null> {
  const response = await requestRaw(`/calendars/shared/${encodeURIComponent(token)}/`)

  if (response.status === 404) return null
  if (!response.ok) {
    throw new ApiError('That calendar could not be loaded.', response.status)
  }
  const raw = await readJson<unknown>(response, 'That calendar could not be loaded.')
  const record = requireRecord(raw, 'calendar')
  return {
    owner: readPerson(record.owner),
    shareSlug: readString(record.share_slug ?? record.shareSlug),
    shareToken: readString(record.share_token ?? record.shareToken),
  }
}

function readCalendarSummary(entry: unknown): CalendarSummary {
  const record = requireRecord(entry, 'calendar')
  const creator = record.creator ?? record.owner
  const owner = readPerson(creator)
  const shareSlug = readString(record.share_slug ?? record.shareSlug)
  const shareToken = readString(record.share_token ?? record.shareToken)
  const isSelf =
    typeof record.is_self === 'boolean'
      ? record.is_self
      : typeof record.isSelf === 'boolean'
        ? record.isSelf
        : false
  return {
    id: readRequiredId(record.calendar_id ?? record.id, 'calendar'),
    owner,
    slotCount: readCount(record.slot_count ?? record.slotCount ?? 0, 'calendar'),
    shareUrl:
      readString(record.share_url ?? record.shareUrl) ??
      (shareSlug
        ? calendarShareUrl(shareSlug)
        : shareToken
          ? calendarShareUrl(calendarSlugFromName(owner.name, shareToken))
          : undefined),
    accessId: isSelf ? undefined : readId(record.access_id ?? record.accessId ?? record.id),
    archivedByVisitor:
      typeof record.archived_by_visitor === 'boolean'
        ? record.archived_by_visitor
        : typeof record.archivedByVisitor === 'boolean'
          ? record.archivedByVisitor
          : false,
    isSelf,
  }
}

export async function getAccessibleCalendars(): Promise<CalendarSummary[]> {
  const raw = await request<unknown>('/calendars/accessible/')
  if (!Array.isArray(raw)) throw new ApiError('The API returned an invalid calendar list.')
  return raw.map(readCalendarSummary)
}

export async function getArchivedCalendars(): Promise<CalendarSummary[]> {
  const raw = await request<unknown>('/calendars/archived/')
  if (!Array.isArray(raw)) {
    throw new ApiError('The API returned an invalid archived calendar list.')
  }
  return raw.map(readCalendarSummary)
}

/** Active and archived calendars for the Other calendars page. */
export async function getOtherCalendars(): Promise<CalendarSummary[]> {
  const [active, archived] = await Promise.all([
    getAccessibleCalendars(),
    getArchivedCalendars(),
  ])
  return [...active, ...archived]
}

export async function getMyCalendar(): Promise<MyCalendar> {
  const [calRaw, accessesRaw] = await Promise.all([
    request<unknown>('/calendars/me/'),
    request<unknown>('/calendars/me/accesses/'),
  ])
  const cal = requireRecord(calRaw, 'calendar')
  if (!Array.isArray(accessesRaw)) {
    throw new ApiError('The API returned an invalid visitor list.')
  }
  const owner = readPerson(cal.owner)
  const shareSlug = readString(cal.share_slug ?? cal.shareSlug)
  const shareToken = readString(cal.share_token ?? cal.shareToken)

  return {
    shareUrl:
      readString(cal.share_url ?? cal.shareUrl) ??
      (shareSlug
        ? calendarShareUrl(shareSlug)
        : shareToken
          ? calendarShareUrl(calendarSlugFromName(owner.name, shareToken))
          : undefined),
    visitors: accessesRaw.map(readVisitor),
  }
}

export async function getSlots(): Promise<SlotSummary[]> {
  const raw = await request<unknown>('/slots/')
  if (!Array.isArray(raw)) throw new ApiError('The API returned an invalid slot list.')
  return raw.map(readSlot)
}

/** Own plus accessible calendars, already visibility-filtered by the API. */
export async function getVisibleSlots(): Promise<SlotSummary[]> {
  const raw = await request<unknown>('/calendars/consolidated/slots/')
  if (!Array.isArray(raw)) throw new ApiError('The API returned an invalid slot list.')
  return raw.map(readSlot)
}

const slotPayload = (input: SlotInput) => ({
  start_datetime: `${input.date}T${input.start}:00Z`,
  end_datetime: `${input.endDate || input.date}T${input.end}:00Z`,
})

export function createSlot(input: SlotInput): Promise<void> {
  return request<void>('/slots/', {
    method: 'POST',
    body: JSON.stringify(slotPayload(input)),
  })
}

export function updateSlot(id: string, input: SlotInput): Promise<void> {
  return request<void>(`/slots/${encodeURIComponent(id)}/`, {
    method: 'PATCH',
    body: JSON.stringify(slotPayload(input)),
  })
}

export function cancelSlot(id: string): Promise<void> {
  return request<void>(`/slots/${encodeURIComponent(id)}/cancel/`, { method: 'POST' })
}

export function createActivity(input: ActivityInput): Promise<void> {
  const { slotId, ...rest } = input
  return request<void>(`/slots/${encodeURIComponent(slotId)}/activities/`, {
    method: 'POST',
    body: JSON.stringify(rest),
  })
}

export function updateActivity(id: string, input: Partial<ActivityInput>): Promise<void> {
  const { slotId: _slotId, ...rest } = input
  return request<void>(`/activities/${encodeURIComponent(id)}/`, {
    method: 'PATCH',
    body: JSON.stringify(rest),
  })
}

export function setActivityStatus(id: string, action: ActivityAction): Promise<void> {
  return request<void>(`/activities/${encodeURIComponent(id)}/${action}/`, {
    method: 'POST',
  })
}

export async function getInterestedUsers(activityId: string): Promise<NamedUser[]> {
  const raw = await request<unknown>(
    `/activities/${encodeURIComponent(activityId)}/interests/`,
  )
  if (!Array.isArray(raw)) {
    throw new ApiError('The API returned an invalid interested-user list.')
  }
  return raw.map(readNamedUser)
}

export function updateAccess(accessId: string, blocked: boolean): Promise<void> {
  return request<void>(`/calendar-access/${encodeURIComponent(accessId)}/block/`, {
    method: 'PATCH',
    body: JSON.stringify({ blocked }),
  })
}

export function archiveAccessibleCalendar(accessId: string, archived: boolean): Promise<void> {
  return request<void>(`/calendar-access/${encodeURIComponent(accessId)}/archive/`, {
    method: 'PATCH',
    body: JSON.stringify({ archived }),
  })
}

export function addInterest(activityId: string): Promise<void> {
  return request<void>(`/activities/${encodeURIComponent(activityId)}/interest/`, {
    method: 'POST',
  })
}

export function removeInterest(activityId: string): Promise<void> {
  return request<void>(`/activities/${encodeURIComponent(activityId)}/interest/`, {
    method: 'DELETE',
  })
}
