import { describe, expect, it } from 'vitest'
import {
  effectiveEndDate,
  formatSlotTime,
  getDateParts,
  groupSlotsByDate,
  slotDayBadge,
  slotDurationLabel,
  slotTimeError,
} from './date-format'
import type { SlotSummary } from './types'

function slot(overrides: Partial<SlotSummary> = {}): SlotSummary {
  const date = overrides.date ?? '2026-11-30'
  return {
    id: 'slot-1',
    ownerId: 'owner-1',
    date,
    endDate: date,
    start: '23:00',
    end: '02:00',
    status: 'Open',
    activities: [],
    ...overrides,
  }
}

describe('end-date-aware slot helpers', () => {
  it('keeps same-day slots compact and accepts a later end time', () => {
    const sameDay = slot({ start: '17:00', end: '19:00' })

    expect(slotTimeError(sameDay)).toBeNull()
    expect(effectiveEndDate(sameDay)).toBe('2026-11-30')
    expect(formatSlotTime(sameDay)).toBe('17:00–19:00')
    expect(slotDayBadge(sameDay)).toBeNull()
    expect(slotDurationLabel(sameDay)).toBe('2 hours')
  })

  it('rejects a same-day end time that is not after the start time', () => {
    expect(slotTimeError(slot({ start: '17:00', end: '16:00' }))).toBe(
      'End time needs to be after the start time.',
    )
    expect(slotTimeError(slot({ start: '17:00', end: '17:00' }))).toBe(
      'End time needs to be after the start time.',
    )
  })

  it('allows an earlier end time when the end date is later', () => {
    const overnight = slot({ endDate: '2026-12-01', start: '23:00', end: '02:00' })
    const first = getDateParts(overnight.date)
    const last = getDateParts(overnight.endDate)

    expect(slotTimeError(overnight)).toBeNull()
    expect(formatSlotTime(overnight)).toBe(
      `${first.caption}, 23:00 → ${last.caption}, 02:00`,
    )
    expect(slotDayBadge(overnight)).toBe('+1 day')
    expect(slotDurationLabel(overnight)).toBe('3 hours')
  })

  it('rejects an end date before the start date', () => {
    expect(slotTimeError(slot({ endDate: '2026-11-29', start: '23:00', end: '02:00' }))).toBe(
      'End date needs to be on or after the start date.',
    )
  })

  it('falls back to the start date for legacy slots without an end date', () => {
    const legacy = { date: '2026-11-30', endDate: '', start: '23:00', end: '02:00' }

    expect(effectiveEndDate(legacy)).toBe('2026-11-30')
    expect(formatSlotTime(legacy)).toBe('23:00–02:00')
  })

  it('groups and sorts by start date even when the end date differs', () => {
    const groups = groupSlotsByDate([
      slot({ id: 'late', date: '2026-12-01', endDate: '2026-12-02', start: '23:00', end: '02:00' }),
      slot({ id: 'early', date: '2026-11-30', endDate: '2026-12-01', start: '08:00', end: '09:00' }),
    ])

    expect(groups.map((group) => group.date)).toEqual(['2026-11-30', '2026-12-01'])
    expect(groups[1].slots[0].endDate).toBe('2026-12-02')
  })
})
