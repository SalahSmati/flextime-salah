import { describe, expect, it } from 'vitest'
import {
  calendarSharePath,
  calendarShareUrl,
  calendarSlugFromName,
  otherCalendarsPath,
} from './calendar-link'

describe('calendar links', () => {
  it('uses the named slug in public calendar URLs', () => {
    const slug = 'john-smith-c8d3f7a1b2'
    expect(calendarSharePath(slug)).toBe(`/calendar/${slug}`)
    expect(calendarShareUrl(slug)).toBe(`${window.location.origin}/calendar/${slug}`)
  })

  it('builds a slug from an owner name and token', () => {
    expect(calendarSlugFromName('John Smith', 'c8d3f7a1b2')).toBe('john-smith-c8d3f7a1b2')
  })

  it('passes the selected owner to Other calendars', () => {
    expect(otherCalendarsPath('owner 1')).toBe('/othercalendars?owner=owner%201')
  })
})
