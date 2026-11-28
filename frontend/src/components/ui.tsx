import { useEffect, useRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { Status } from '../lib/types'
import { Icon } from './Icon'

export const inputClass =
  'mt-2 min-h-11 w-full rounded-lg border border-[#dcded4] bg-white px-3 py-2.5 text-sm outline-offset-2'

export type AvatarSize = 'small' | 'normal' | 'large'

export type AvatarProps = {
  name: string
  color?: string
  size?: AvatarSize
}

const avatarSizeClass: Record<AvatarSize, string> = {
  small: 'h-7 w-7 text-[12px]',
  normal: 'h-9 w-9 text-[12px]',
  large: 'h-12 w-12 text-base',
}

export function Avatar({ name, color = '#e5ecd8', size = 'normal' }: AvatarProps) {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')

  return (
    <span
      title={name}
      aria-label={name}
      style={{ backgroundColor: color }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[#514d42] ${avatarSizeClass[size]}`}
    >
      {initials}
    </span>
  )
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  children: ReactNode
}

const buttonVariantClass: Record<ButtonVariant, string> = {
  primary: 'bg-[#315747] text-white hover:bg-[#254838]',
  secondary:
    'border border-[#dedfd5] bg-white text-[#3d453b] hover:bg-[#f5f5ef]',
  danger: 'bg-[#a83e32] text-white hover:bg-[#8b3027]',
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariantClass[variant]} ${className}`}
    >
      {children}
    </button>
  )
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5 text-[#315747]">
      <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#315747] text-[#f1f2df]">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 17V8a3 3 0 0 1 3-3h9M5 11h10M11 19V9m0 10h7"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="19" cy="5" r="2" fill="#d7dca7" />
        </svg>
      </span>
      <span className="text-[25px] font-bold tracking-[-1.2px]">
        FlexTime<span className="text-[#a0ad77]">.</span>
      </span>
    </div>
  )
}

const statusChipClass: Record<Status, string> = {
  Open: 'bg-[#edf3fa] text-[#43668e]',
  Confirmed: 'bg-[#eaf2e9] text-[#3f6a46]',
  Closed: 'bg-[#faf0da] text-[#8b6521]',
  Cancelled: 'bg-[#f0efec] text-[#706e69]',
}

export function StatusChip({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium whitespace-nowrap ${statusChipClass[status]}`}
    >
      {status === 'Confirmed' ? (
        <Icon name="check" size={12} />
      ) : status === 'Closed' ? (
        <Icon name="lock" size={11} />
      ) : (
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
      )}
      {status}
    </span>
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#202b254d] p-3 sm:items-center"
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
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#e5e4dc] bg-[#faf8f5] p-6 shadow-lg"
      >
        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <button
            aria-label="Close dialog"
            className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[#ecece3]"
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
      <p className="break-words text-sm leading-relaxed text-[#717967]">{text}</p>
      <div className="mt-7 flex justify-end gap-2">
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
    <div
      role="status"
      className="fixed bottom-24 left-1/2 z-[70] flex w-[calc(100%-32px)] max-w-lg -translate-x-1/2 items-center gap-3 rounded-xl border border-[#d7dfca] bg-[#f0f4e8] px-4 py-3 text-sm text-[#395832] shadow-sm md:bottom-7"
    >
      <Icon name="check" size={18} />
      <span className="flex-1">{text}</span>
      {undo && (
        <button className="min-h-11 font-semibold underline" onClick={undo}>
          Undo
        </button>
      )}
      <button
        aria-label="Dismiss notification"
        onClick={onDismiss}
        className="flex h-11 w-9 items-center justify-center"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  )
}
