import type { SlotInput, SlotSummary } from './types'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export type DateParts = {
  weekday: string
  day: string
  monthShort: string
  month: string
  year: string
  caption: string
  longDate: string
  shortDate: string
}

/** Date keys come from the API as YYYY-MM-DD. Build with local fields so the displayed day
 * never shifts because of the browser's timezone (parsing "2026-01-01" directly uses UTC). */
function dateFromKey(key: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return undefined

  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, monthIndex, day)

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== monthIndex ||
    date.getDate() !== day
  ) {
    return undefined
  }
  return date
}

export function getDateParts(key: string): DateParts {
  const date = dateFromKey(key)
  if (!date) {
    return {
      weekday: '',
      day: '—',
      monthShort: '',
      month: '',
      year: '',
      caption: key,
      longDate: key,
      shortDate: key,
    }
  }

  const month = date.getMonth()
  const day = date.getDate()
  const monthShort = months[month]

  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    day: String(day),
    monthShort,
    month: date.toLocaleDateString('en-US', { month: 'long' }),
    year: String(date.getFullYear()),
    caption: `${monthShort} ${day}`,
    longDate: date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
    shortDate: date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }),
  }
}

/** Slot times are wall-clock labels from the API (HH:mm), so keep them verbatim. */
export function formatTime(value: string): string {
  return value.length >= 5 ? value.slice(0, 5) : value
}

export type SlotTimes = Pick<SlotInput, 'date' | 'start' | 'endDate' | 'end'>

/** Legacy slots have no explicit end date, so they end on the day they start. */
export function effectiveEndDate(slot: { date: string; endDate?: string }): string {
  return slot.endDate || slot.date
}

/** Whole-day difference between two date keys; negative when `end` is before `start`. */
export function dateKeyDifference(start: string, end: string): number {
  const from = dateFromKey(start)
  const to = dateFromKey(end)
  if (!from || !to) return 0
  return Math.round((to.getTime() - from.getTime()) / 86_400_000)
}

/** Inline validation shared by create and edit forms. */
export function slotTimeError(value: SlotTimes): string | null {
  const { date, endDate, start, end } = value
  if (!date || !endDate || !start || !end) {
    return 'Enter a start date, start time, end date and end time.'
  }

  const from = dateFromKey(date)
  const to = dateFromKey(endDate)
  if (!from || !to) return 'Enter valid dates for this slot.'
  if (to < from) return 'End date needs to be on or after the start date.'
  if (to.getTime() === from.getTime() && formatTime(end) <= formatTime(start)) {
    return 'End time needs to be after the start time.'
  }
  return null
}

/** Compact display: same-day slots stay terse; overnight slots include both dates. */
export function formatSlotTime(slot: SlotTimes): string {
  const endDate = effectiveEndDate(slot)
  const start = formatTime(slot.start)
  const end = formatTime(slot.end)
  if (endDate === slot.date) return `${start}–${end}`

  const first = getDateParts(slot.date)
  const last = getDateParts(endDate)
  const lastLabel =
    first.year === last.year ? last.caption : `${last.caption}, ${last.year}`
  return `${first.caption}, ${start} → ${lastLabel}, ${end}`
}

/** Small badge copy for slots that spill into another day. */
export function slotDayBadge(slot: SlotTimes): string | null {
  const days = dateKeyDifference(slot.date, effectiveEndDate(slot))
  if (days <= 0) return null
  return days === 1 ? '+1 day' : `+${days} days`
}

/** Wall-clock duration, including whole days for overnight slots. */
export function slotDurationLabel(slot: SlotTimes): string {
  const minutes = (value: string) => {
    const [hours = '0', mins = '0'] = formatTime(value).split(':')
    return Number(hours) * 60 + Number(mins)
  }
  const total = Math.max(
    0,
    dateKeyDifference(slot.date, effectiveEndDate(slot)) * 1440 +
      minutes(slot.end) -
      minutes(slot.start),
  )
  if (!Number.isFinite(total)) return ''
  const hours = total / 60
  const label = Number.isInteger(hours) ? String(hours) : hours.toFixed(1)
  return `${label} ${hours === 1 ? 'hour' : 'hours'}`
}

export function todayKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
}

/** Add or subtract days from a YYYY-MM-DD key without shifting across time zones. */
export function shiftDateKey(key: string, days: number): string {
  const date = dateFromKey(key)
  if (!date) return key
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

/** Monday-to-Sunday keys for the week containing the given day. */
export function weekDateKeys(reference: string = todayKey()): string[] {
  const date = dateFromKey(reference)
  if (!date) return []
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => shiftDateKey(keyFromDate(date), index))
}

function keyFromDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

/** Compact label for a Monday–Sunday range, e.g. "Nov 24 – 30" or "Nov 30 – Dec 6". */
export function formatWeekRange(days: string[]): string {
  if (days.length === 0) return ''
  const first = getDateParts(days[0])
  const last = getDateParts(days[days.length - 1])
  if (!first.year || !last.year) return ''

  const start = `${first.monthShort} ${first.day}`
  const end = first.month === last.month ? last.day : `${last.monthShort} ${last.day}`
  return `${start} – ${end}`
}

export type SlotGroup = { date: string; slots: SlotSummary[] }

/** Chronological day groups, with each day's slots ordered by start time. */
export function groupSlotsByDate(slots: SlotSummary[]): SlotGroup[] {
  const byDate = new Map<string, SlotSummary[]>()
  for (const slot of slots) {
    const group = byDate.get(slot.date)
    if (group) group.push(slot)
    else byDate.set(slot.date, [slot])
  }

  return Array.from(byDate, ([date, group]) => ({
    date,
    slots: [...group].sort(
      (a, b) =>
        formatTime(a.start).localeCompare(formatTime(b.start)) ||
        effectiveEndDate(a).localeCompare(effectiveEndDate(b)) ||
        formatTime(a.end).localeCompare(formatTime(b.end)) ||
        a.id.localeCompare(b.id),
    ),
  })).sort((a, b) => a.date.localeCompare(b.date))
}
