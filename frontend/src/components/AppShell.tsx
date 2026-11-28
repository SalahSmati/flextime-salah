import { useCallback, useMemo, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import { getAccessibleCalendars } from '../lib/api'
import type { AppShellOutletContext } from '../lib/layout-context'
import { useApiList } from '../lib/use-api-list'
import { Icon } from './Icon'
import { BottomNav, Sidebar, Topbar } from './navigation'
import { Avatar, Button, ConfirmDialog, Modal, Toast } from './ui'

type ToastState = { text: string; undo?: () => void }

export function AppShell() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const { items: calendars } = useApiList(getAccessibleCalendars)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  const dismissToast = useCallback(() => setToast(null), [])
  const showToast = useCallback((text: string, undo?: () => void) => {
    setToast({ text, undo })
  }, [])

  const openNewSlot = useCallback(() => {

  }, [])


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
    <div className="min-h-screen bg-[#faf8f5] text-[#303b2f]">
      {user && (
        <Sidebar
          user={user}
          calendarCount={calendars.length}
          onSignOut={() => setConfirmSignOut(true)}
        />
      )}
      <div className="md:ml-[218px] xl:ml-[236px]">
        {user && (
          <Topbar
            user={user}
            onNewSlot={openNewSlot}
            onAccount={() => setAccountOpen(true)}
          />
        )}
        <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-7 sm:px-6 md:pb-8 lg:px-8 lg:pt-8">
          <Outlet context={outletContext} />
        </main>
      </div>

      <BottomNav />
      <Button
        onClick={openNewSlot}
        className="fixed bottom-[94px] right-5 z-20 rounded-full px-5 shadow-sm md:hidden"
      >
        <Icon name="plus" size={18} />
        New slot
      </Button>

      {accountOpen && user && (
        <Modal title="Your personal space" close={() => setAccountOpen(false)}>
          <div className="flex items-center gap-3">
            <Avatar name={user.name} color={user.color} size="large" />
            <div>
              <p className="text-sm font-semibold">{user.name}</p>
              <p className="mt-0.5 text-[12px] text-[#7b8270]">Your personal space</p>
            </div>
          </div>
          <Button
            variant="secondary"
            className="mt-7 w-full"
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
