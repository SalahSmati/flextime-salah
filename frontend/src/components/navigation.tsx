import { NavLink, useLocation } from 'react-router-dom'
import { navItems, navLabelForPath } from '../lib/navigation'
import type { AuthUser } from '../lib/types'
import { Icon } from './Icon'
import { Avatar, Logo } from './ui'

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

export function Sidebar({ user, calendarCount = 0, onSignOut }: SidebarProps) {
  return (
    <aside className="sidebar">
      <Logo />
      <p className="sidebar__label sidebar__label--first">Make room for life</p>
      <nav className="sidebar__nav" aria-label="Main navigation">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => `sidebar__link${isActive ? ' is-active' : ''}`}
          >
            <Icon name={item.icon} size={19} />
            <span className="u-truncate">{item.label}</span>
            {item.label === 'Other calendars' && (
              <span className="sidebar__count">{calendarCount}</span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar__bottom">
        <button onClick={onSignOut} className="sidebar__account">
          <Avatar name={user.name} seed={user.id} />
          <span className="sidebar__account-info">
            <span className="sidebar__account-name u-truncate">{user.name}</span>
            <span className="sidebar__account-copy">Your personal space</span>
          </span>
          <Icon name="logout" size={17} />
        </button>
      </div>
    </aside>
  )
}

export type TopbarProps = {
  user: AuthUser
  onAccount: () => void
}

export function Topbar({ user, onAccount }: TopbarProps) {
  const { pathname } = useLocation()
  const page = navLabelForPath(pathname)

  return (
    <header className="topbar">
      <div className="topbar__crumb">
        <Icon name="calendar" size={16} />
        <span>Your space</span>
        <span className="topbar__separator" aria-hidden="true">
          /
        </span>
        <span className="topbar__page u-truncate">{page ?? 'Your space'}</span>
      </div>
      <div className="topbar__mobile">
        <Logo />
      </div>
      <div className="topbar__actions">
        <span className="topbar__today">{todayLabel}</span>
        <button
          aria-label="Account"
          onClick={onAccount}
          className="topbar__account"
        >
          <Avatar name={user.name} seed={user.id} />
        </button>
      </div>
    </header>
  )
}

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {navItems.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          className={({ isActive }) => `bottom-nav__item${isActive ? ' is-active' : ''}`}
        >
          <Icon name={item.icon} size={20} />
          <span className="u-truncate">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
