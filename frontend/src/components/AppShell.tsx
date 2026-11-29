import { useCallback, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import { getAccessibleCalendars } from '../lib/api'
import { useDashboardActions } from '../lib/dashboard-queries'
import type { AppShellOutletContext } from '../lib/layout-context'
import { useApiList } from '../lib/use-api-list'
import { SlotDialog } from './dashboard-parts'
import { Icon } from './Icon'
import { BottomNav, Sidebar, Topbar } from './navigation'
import { Avatar, Button, ConfirmDialog, Modal, Toast } from './ui'

type ToastState = { text: string; undo?: () => void }

export function AppShell() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { items: calendars } = useApiList(getAccessibleCalendars)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [newSlotOpen, setNewSlotOpen] = useState(false)

  const dismissToast = useCallback(() => setToast(null), [])
  const showToast = useCallback((text: string, undo?: () => void) => {
    setToast({ text, undo })
  }, [])

  // The My calendar page owns its own SlotModal (with its own defaults and selection behaviour).
  const usesPageNewSlot = pathname === '/my-calendar' || pathname === '/mycalendar'

  const openNewSlot = useCallback(() => setNewSlotOpen(true), [])
  const actions = useDashboardActions(showToast)

  const handleSignOut = useCallback(async () => {
    try {
      await signOut()
      setConfirmSignOut(false)
      navigate('/signin', { replace: true })
    } catch {
      setConfirmSignOut(false)
      showToast('Sign out didnt complete. Please try again.')
    }
  }, [navigate, showToast, signOut])

  const outletContext = useMemo<AppShellOutletContext>(
    () => ({ openNewSlot, showToast }),
    [openNewSlot, showToast],
  )

  return (
    <div className="app-shell">
      {user && (
        <Sidebar
          user={user}
          calendarCount={calendars.length}
          onSignOut={() => setConfirmSignOut(true)}
        />
      )}
      <div className="app-shell__body">
        {user && (
          <Topbar
            user={user}
            onAccount={() => setAccountOpen(true)}
          />
        )}
        <main className="app-main">
          <Outlet context={outletContext} />
        </main>
      </div>

      <BottomNav />
      {!usesPageNewSlot && (
        <Button
          onClick={openNewSlot}
          className="fab"
          aria-label="New slot"
        >
          <Icon name="plus" size={22} />
        </Button>
      )}

      {!usesPageNewSlot && newSlotOpen && (
        <SlotDialog
          title="New slot"
          onClose={() => setNewSlotOpen(false)}
          onSubmit={actions.createSlot}
        />
      )}

      {accountOpen && user && (
        <Modal title="Your personal space" close={() => setAccountOpen(false)}>
          <div className="account-card">
            <Avatar name={user.name} seed={user.id} size="large" />
            <div className="account-card__info">
              <p className="account-card__name">{user.name}</p>
              <p className="account-card__copy">Your personal space</p>
            </div>
          </div>
          <Button
            variant="secondary"
            className="button--full"
            onClick={() => {
              setAccountOpen(false)
              setConfirmSignOut(true)
            }}
          >
            <Icon name="logout" size={17} />
            Sign out
          </Button>
        </Modal>
      )}

      {confirmSignOut && (
        <ConfirmDialog
          title="Sign out?"
          text="You’ll need a new sign-in link to come back."
          confirmLabel="Sign out"
          onConfirm={() => void handleSignOut()}
          onCancel={() => setConfirmSignOut(false)}
        />
      )}

      {toast && <Toast text={toast.text} undo={toast.undo} onDismiss={dismissToast} />}
    </div>
  )
}
