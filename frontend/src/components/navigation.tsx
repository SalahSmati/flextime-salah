import { NavLink, useLocation } from 'react-router-dom'
import { navItems, navLabelForPath } from '../lib/navigation'
import type { AuthUser } from '../lib/types'
import { Icon } from './Icon'
import { Avatar, Button, Logo } from './ui'

const todayLabel = new Date().toLocaleDateString('en-US', {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
})

export type SidebarProps = {
  user: AuthUser
  calendarCount?: number
  onSignOut?: () => void
}

export function Sidebar({
  user,
  calendarCount = 0,
  onSignOut,
}: SidebarProps) {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[218px] flex-col border-r border-[#e4e5db] bg-[#f3f3eb] px-5 py-8 md:flex xl:w-[236px]">
      <Logo />
      <p className="mb-3 mt-12 px-3 text-[12px] font-medium uppercase tracking-[1.5px] text-[#7f8576]">
        Make room for life
      </p>
      <nav className="space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-sm ${
                isActive
                  ? 'bg-[#e1e8d8] font-semibold text-[#36533a]'
                  : 'text-[#69705f] hover:bg-[#e9ecdf]'
              }`
            }
          >
            <Icon name={item.icon} size={19} />
            {item.label}
            {item.label === 'Other calendars' && (
              <span className="ml-auto text-[12px]">{calendarCount}</span>
            )}
          </NavLink>
        ))}
      </nav>

    

      <div className="mt-auto">
        <button
          onClick={onSignOut}
          className="flex min-h-11 w-full items-center gap-2.5 border-t border-[#dfe3d4] pt-5 text-left"
        >
          <Avatar name={user.name} color={user.color} />
          <span className="flex-1">
            <span className="block text-sm font-semibold">{user.name}</span>
          </span>
          <Icon name="logout" size={17} className="text-[#7b8270]" />
        </button>
      </div>
    </aside>
  )
}

export type TopbarProps = {
  user: AuthUser
  onNewSlot: () => void
  onAccount: () => void
}

export function Topbar({ user, onNewSlot, onAccount }: TopbarProps) {
  const { pathname } = useLocation()
  const page = navLabelForPath(pathname)

  return (
    <header className="flex h-[76px] items-center justify-between gap-3 border-b border-[#e5e5dc] bg-[#fdfbf8] px-4 sm:px-5 lg:px-8">

      <div className="hidden min-w-0 items-center gap-2 text-sm text-[#7d8275] md:flex">
        <Icon name="calendar" size={16} className="shrink-0" />
        <span className="shrink-0">Your space</span>
        <span className="mx-2 shrink-0 text-[#b8bdaf]">/</span>
        <span className="truncate text-[#49533f]">{page ?? 'Your space'}</span>
      </div>
      <div className="min-w-0 md:hidden">
        <Logo />
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">

        <span className="hidden text-sm text-[#717765] lg:block">{todayLabel}</span>
        <button
          aria-label="Account"
          onClick={onAccount}
          className="shrink-0 rounded-full md:hidden"
        >
          <Avatar name={user.name} color={user.color} />
        </button>

        <Button
          aria-label="New slot"
          onClick={onNewSlot}
          className="hidden md:inline-flex"
        >
          <Icon name="plus" size={18} />
          <span className="hidden lg:inline">New slot</span>
        </Button>
      </div>
    </header>
  )
}

export function BottomNav() {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-[#e1e4d8] bg-[#faf9f4] px-1 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 md:hidden"
    >
      {navItems.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          className={({ isActive }) =>
            `flex min-h-12 flex-1 flex-col items-center gap-1 py-1 text-[12px] ${
              isActive ? 'font-semibold text-[#315747]' : 'text-[#7e8574]'
            }`
          }
        >
          <Icon name={item.icon} size={20} />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}
