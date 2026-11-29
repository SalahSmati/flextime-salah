import { useEffect, useRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { getCategory } from '../lib/categories'
import type { NamedUser, Status } from '../lib/types'
import { Icon } from './Icon'

export const inputClass = 'field__input'

export type AvatarSize = 'small' | 'normal' | 'large'

export type AvatarProps = {
  name: string
  seed?: string
  size?: AvatarSize
}

const avatarToneCount = 6

/** Stable, frontend-only tone selection. No color data comes from the API. */
function avatarTone(seed: string): number {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }
  return hash % avatarToneCount
}

export function Avatar({ name, seed = name, size = 'normal' }: AvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .join('')
    .slice(0, 2)

  return (
    <span
      title={name}
      aria-label={name}
      className={`avatar avatar--${size} avatar--tone-${avatarTone(seed)}`}
    >
      {initials || '?'}
    </span>
  )
}

export function AvatarStack({
  users,
  count = users.length,
  max = 3,
}: {
  users: NamedUser[]
  count?: number
  max?: number
}) {
  const shown = users.slice(0, max)
  const extra = count - shown.length

  return (
    <span className="avatar-stack" aria-label={`${count} interested people`}>
      {shown.map((user, index) => (
        <Avatar
          key={`${user.id}-${index}`}
          name={`${user.firstName} ${user.lastName}`.trim()}
          seed={user.id}
          size="small"
        />
      ))}
      {extra > 0 && <span className="avatar avatar--small avatar-stack__more">+{extra}</span>}
    </span>
  )
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  children: ReactNode
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button {...props} type={type} className={`button button--${variant} ${className}`.trim()}>
      {children}
    </button>
  )
}

export function Logo() {
  return (
    <div className="logo">
      <span className="logo__mark" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M5 17V8a3 3 0 0 1 3-3h9M5 11h10M11 19V9m0 10h7"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="19" cy="5" r="2" fill="#d7dca7" />
        </svg>
      </span>
      <span className="logo__word">
        FlexTime<span className="logo__dot">.</span>
      </span>
    </div>
  )
}

export function StatusChip({ status }: { status: Status }) {
  return (
    <span className={`status-chip status-chip--${status.toLowerCase()}`}>
      {status === 'Confirmed' ? (
        <Icon name="check" size={12} />
      ) : status === 'Closed' ? (
        <Icon name="lock" size={11} />
      ) : (
        <span className="status-chip__dot" aria-hidden="true" />
      )}
      {status}
    </span>
  )
}

export function CategoryChip({ value }: { value: string }) {
  const category = getCategory(value)
  return (
    <span className={`category-chip category-chip--${category.tint}`}>
      <Icon name={category.icon} size={14} />
      <span className="u-truncate">{category.label}</span>
    </span>
  )
}

export type PageHeaderProps = {
  eyebrow: string
  title: string
  subtitle: string
  showShare?: boolean
  shareSlot?: ReactNode
}

/** Shared page intro. The share slot is opt-in so overview pages stay read-only. */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  showShare = false,
  shareSlot,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-header__copy">
        <p className="page-header__eyebrow">{eyebrow}</p>
        <h1 className="page-header__title">{title}</h1>
        <p className="page-header__subtitle">{subtitle}</p>
      </div>
      {showShare && shareSlot ? <div className="page-header__aside">{shareSlot}</div> : null}
    </header>
  )
}

export type ModalProps = {
  title: string
  children: ReactNode
  close: () => void
}

const focusableSelector =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'

export function Modal({ title, children, close }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(close)

  useEffect(() => {
    closeRef.current = close
  }, [close])

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    panelRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector))
      if (focusable.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      if (!panel.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus()
    }
  }, [])

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal-panel"
      >
        <div className="modal-panel__head">
          <h2 className="modal-panel__title">{title}</h2>
          <button
            aria-label="Close dialog"
            className="icon-button"
            onClick={close}
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export type ConfirmDialogProps = {
  title: string
  text: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  text,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} close={onCancel}>
      <p className="confirm-dialog__text">{text}</p>
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}

export type ToastProps = {
  text: string
  undo?: () => void
  onDismiss: () => void
  duration?: number
}

export function Toast({ text, undo, onDismiss, duration = 6000 }: ToastProps) {
  const dismissRef = useRef(onDismiss)

  useEffect(() => {
    dismissRef.current = onDismiss
  }, [onDismiss])

  useEffect(() => {
    if (duration <= 0) return
    const timeout = window.setTimeout(() => dismissRef.current(), duration)
    return () => window.clearTimeout(timeout)
  }, [duration, text])

  return (
    <div className="toast" role="status">
      <Icon name="check" size={18} />
      <span className="toast__text">{text}</span>
      {undo && (
        <button
          className="toast__action"
          onClick={() => {
            undo()
            onDismiss()
          }}
        >
          Undo
        </button>
      )}
      <button
        aria-label="Dismiss notification"
        onClick={onDismiss}
        className="toast__dismiss"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  )
}
