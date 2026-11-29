export const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: 'grid' },
  { label: 'My calendar', path: '/my-calendar', icon: 'calendar' },
  { label: 'Other calendars', path: '/othercalendars', icon: 'people' },
] as const

export type NavItem = (typeof navItems)[number]
export type NavLabel = NavItem['label']

export function navLabelForPath(pathname: string): NavLabel | null {
  const aliases: Record<string, string> = {
    '/mycalendar': '/my-calendar',
    '/calendars': '/othercalendars',
  }
  const canonicalPath = aliases[pathname] ?? pathname
  const item = navItems.find(
    (candidate) =>
      canonicalPath === candidate.path || canonicalPath.startsWith(`${candidate.path}/`),
  )
  return item?.label ?? null
}
