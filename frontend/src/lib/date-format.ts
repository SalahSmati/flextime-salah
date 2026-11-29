import type { SlotSummary } from './types'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export type DateParts = {
  weekday: string
  day: string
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
    return { weekday: '', day: '—', caption: key, longDate: key, shortDate: key }
  }

  const month = date.getMonth()
  const day = date.getDate()

  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    day: String(day),
    caption: `${months[month]} ${day}`,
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
        formatTime(a.end).localeCompare(formatTime(b.end)) ||
        a.id.localeCompare(b.id),
    ),
  })).sort((a, b) => a.date.localeCompare(b.date))
}
