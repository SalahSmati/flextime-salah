import { describe, expect, it } from 'vitest'
import { navItems, navLabelForPath } from './navigation'

describe('navigation', () => {
  it('links Other calendars to the new page', () => {
    expect(navItems.find((item) => item.label === 'Other calendars')?.path).toBe('/othercalendars')
  })

  it('resolves canonical and legacy paths to their labels', () => {
    expect(navLabelForPath('/othercalendars')).toBe('Other calendars')
    expect(navLabelForPath('/mycalendar')).toBe('My calendar')
    expect(navLabelForPath('/calendars')).toBeNull()
  })
})
