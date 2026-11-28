export const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: 'grid' },
  { label: 'My calendar', path: '/my-calendar', icon: 'calendar' },
  { label: 'Other calendars', path: '/calendars', icon: 'people' },
] as const

export type NavItem = (typeof navItems)[number]
export type NavLabel = NavItem['label']

export function navLabelForPath(pathname: string): NavLabel | null {
  const item = navItems.find(
    (candidate) =>
      pathname === candidate.path || pathname.startsWith(`${candidate.path}/`),
  )
  return item?.label ?? null
}
