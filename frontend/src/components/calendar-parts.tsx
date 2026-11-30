import { Fragment, useEffect, useRef, useState } from 'react'
import type { DashboardActions } from '../lib/dashboard-queries'
import { categories, getCategory } from '../lib/categories'
import {
  formatSlotTime,
  formatWeekRange,
  getDateParts,
  effectiveEndDate,
  slotDayBadge,
  slotDurationLabel,
  slotTimeError,
  type SlotGroup,
} from '../lib/date-format'
import type { Activity, ActivityAction, ActivityInput, NamedUser, SlotInput, SlotSummary, Visitor } from '../lib/types'
import { SlotDialog, InterestedPeople } from './dashboard-parts'
import { Icon } from './Icon'
import { SlotFields } from './slot-fields'
import {
  Avatar,
  AvatarStack,
  Button,
  CategoryChip,
  ConfirmDialog,
  Modal,
  StatusChip,
  inputClass,
} from './ui'

export type CalendarView = 'List' | 'Week'

export function ViewToggle({
  view,
  onChange,
}: {
  view: CalendarView
  onChange: (view: CalendarView) => void
}) {
  return (
    <div className="view-toggle" role="group" aria-label="Calendar view">
      {(['List', 'Week'] as const).map((option) => (
        <button
          key={option}
          type="button"
          className={`view-toggle__button${view === option ? ' is-active' : ''}`}
          aria-pressed={view === option}
          onClick={() => onChange(option)}
        >
          <Icon name={option === 'List' ? 'grid' : 'calendar'} size={14} />
          {option}
        </button>
      ))}
    </div>
  )
}

export function WeekStrip({
  days,
  selectedDate,
  hasSlot,
  onSelect,
  onClear,
  onPreviousWeek,
  onNextWeek,
  onThisWeek,
}: {
  days: string[]
  selectedDate: string | null
  hasSlot: (date: string) => boolean
  onSelect: (date: string) => void
  onClear: () => void
  onPreviousWeek?: () => void
  onNextWeek?: () => void
  onThisWeek?: () => void
}) {
  const first = days[0] ? getDateParts(days[0]) : undefined
  const last = days.length ? getDateParts(days[days.length - 1]) : undefined
  const rangeLabel = formatWeekRange(days)
  const fullRangeLabel =
    first?.year && last?.year
      ? `Week of ${first.month} ${first.day}, ${first.year} to ${last.month} ${last.day}, ${last.year}`
      : undefined
  const years = Array.from(
    new Set([first?.year, last?.year].filter((year): year is string => Boolean(year))),
  )

  return (
    <section className="week-strip" aria-label="Week picker">
      <div className="week-strip__head">
        <span className="week-strip__heading">
          <span className="week-strip__label" aria-label={fullRangeLabel}>
            {rangeLabel || 'No dates'}
          </span>
          <span className="week-strip__years">
            {years.map((year, index) => (
              <Fragment key={year}>
                {index > 0 && (
                  <span className="week-strip__year-separator" aria-hidden="true">
                    –
                  </span>
                )}
                <span className="week-strip__year">{year}</span>
              </Fragment>
            ))}
          </span>
        </span>
        <div className="week-strip__actions">
          {(onPreviousWeek || onNextWeek || onThisWeek) && (
            <div className="week-strip__nav" role="group" aria-label="Week navigation">
              <button
                type="button"
                className="week-strip__nav-button"
                aria-label="Previous week"
                onClick={onPreviousWeek}
              >
                <Icon name="back" size={15} />
              </button>
              <button type="button" className="week-strip__today" onClick={onThisWeek}>
                This week
              </button>
              <button
                type="button"
                className="week-strip__nav-button"
                aria-label="Next week"
                onClick={onNextWeek}
              >
                <Icon name="arrow" size={15} />
              </button>
            </div>
          )}
          {selectedDate && (
            <button type="button" className="week-strip__clear" onClick={onClear}>
              Show all dates
            </button>
          )}
        </div>
      </div>
      <div className="week-strip__days">
        {days.map((day) => {
          const parts = getDateParts(day)
          return (
            <button
              key={day}
              type="button"
              className={`week-strip__day${selectedDate === day ? ' is-selected' : ''}`}
              aria-pressed={selectedDate === day}
              aria-label={parts.longDate}
              onClick={() => onSelect(day)}
            >
              <span className="week-strip__weekday">{parts.weekday.slice(0, 1)}</span>
              <span className="week-strip__number">{parts.day}</span>
              <span
                className={`week-strip__dot${hasSlot(day) ? ' has-slot' : ''}`}
                aria-hidden="true"
              />
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function SlotGroupList({
  groups,
  selectedId,
  onSelect,
  showOwner = false,
  ownerLabel,
}: {
  groups: SlotGroup[]
  selectedId: string | null
  onSelect: (slot: SlotSummary) => void
  showOwner?: boolean
  ownerLabel?: (slot: SlotSummary) => string
}) {
  return (
    <div className="slot-groups">
      {groups.map((group) => {
        const parts = getDateParts(group.date)
        return (
          <section className="date-group" key={group.date} aria-label={parts.longDate}>
            <div className="date-heading">
              <div className="date-block" aria-hidden="true">
                <span className="date-block__weekday">{parts.weekday}</span>
                <strong className="date-block__day">{parts.day}</strong>
              </div>
              <div className="date-heading__rest">
                <span className="date-heading__caption">{parts.caption}</span>
                <span className="hairline" aria-hidden="true" />
              </div>
            </div>
            <div className="slot-rows">
              {group.slots.map((slot) => {
                const interested = slot.activities.reduce(
                  (total, activity) => total + activity.interestedCount,
                  0,
                )
                const badge = slotDayBadge(slot)
                const owner = showOwner ? (ownerLabel?.(slot) ?? slot.ownerName) : undefined
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className={`slot-row${selectedId === slot.id ? ' is-open' : ''}`}
                    aria-pressed={selectedId === slot.id}
                    onClick={() => onSelect(slot)}
                  >
                    <span className="slot-row__time">{formatSlotTime(slot)}</span>
                    {badge && <span className="slot-row__badge">{badge}</span>}
                    {owner ? <span className="slot-row__owner u-truncate">{owner}</span> : null}
                    <StatusChip status={slot.status} />
                    <span className="slot-row__meta">
                      {slot.activities.length}{' '}
                      {slot.activities.length === 1 ? 'activity' : 'activities'}
                    </span>
                    <span className="slot-row__meta">{interested} interested</span>
                    <Icon name="down" size={16} className="slot-row__chevron" />
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export function WeekGrid({
  days,
  slots,
  selectedId,
  selectedDate,
  onSelect,
  showOwner = false,
  ownerLabel,
}: {
  days: string[]
  slots: SlotSummary[]
  selectedId: string | null
  selectedDate?: string | null
  onSelect: (slot: SlotSummary) => void
  showOwner?: boolean
  ownerLabel?: (slot: SlotSummary) => string
}) {
  return (
    <div className="week-grid-scroll" role="group" aria-label="Week slots">
      <div className="week-grid">
        {days.map((day) => {
          const parts = getDateParts(day)
          const daySlots = slots.filter((slot) => slot.date === day)
          return (
            <section
              className={`week-grid__day${selectedDate === day ? ' is-selected' : ''}`}
              key={day}
              aria-label={parts.longDate}
            >
              <p className="week-grid__label">
                {parts.weekday} {parts.day}
              </p>
              <div className="week-grid__slots">
                {daySlots.length === 0 ? (
                  <p className="week-grid__empty">No slots</p>
                ) : (
                  daySlots.map((slot) => {
                    const category = getCategory(slot.activities[0]?.category ?? 'other')
                    const badge = slotDayBadge(slot)
                    const owner = showOwner ? (ownerLabel?.(slot) ?? slot.ownerName) : undefined
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        className={`week-grid__slot${selectedId === slot.id ? ' is-selected' : ''}`}
                        aria-label={formatSlotTime(slot)}
                        aria-pressed={selectedId === slot.id}
                        onClick={() => onSelect(slot)}
                      >
                        <span className="week-grid__time">{formatSlotTime(slot)}</span>
                        {badge && <span className="week-grid__badge">{badge}</span>}
                        {owner ? (
                          <span className="week-grid__owner u-truncate">{owner}</span>
                        ) : null}
                        <Icon name={category.icon} size={17} />
                      </button>
                    )
                  })
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export function SlotModal({
  title = 'New slot',
  initial,
  minDate,
  onClose,
  onSubmit,
}: {
  title?: string
  initial?: SlotInput
  minDate: string
  onClose: () => void
  onSubmit: (input: SlotInput) => Promise<boolean>
}) {
  const [date, setDate] = useState(initial?.date ?? '')
  const [endDate, setEndDate] = useState(initial?.endDate ?? initial?.date ?? '')
  const [start, setStart] = useState(initial?.start ?? '')
  const [end, setEnd] = useState(initial?.end ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const value = { date, endDate, start, end }

  const change = (next: SlotInput) => {
    if (next.date !== date) {
      setDate(next.date)
      // Keep the common same-day default in step with the start date until the user
      // deliberately chooses a different end date.
      setEndDate((current) => (!current || current === date ? next.date : current))
    } else {
      setEndDate(next.endDate)
    }
    setStart(next.start)
    setEnd(next.end)
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitted(true)
    if (slotTimeError(value) || busy) return
    setBusy(true)
    const saved = await onSubmit(value)
    setBusy(false)
    if (saved) onClose()
  }

  return (
    <Modal title={title} close={onClose}>
      <form onSubmit={(event) => void submit(event)} className="form-stack" noValidate>
        <SlotFields value={value} onChange={change} minDate={minDate} submitted={submitted} />
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create slot'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function ActivityModal({
  slotId,
  activity,
  onClose,
  onSubmit,
}: {
  slotId: string
  activity?: Activity
  onClose: () => void
  onSubmit: (input: ActivityInput) => Promise<boolean>
}) {
  const [category, setCategory] = useState(activity?.category ?? categories[0].key)
  const [title, setTitle] = useState(activity?.title ?? '')
  const [description, setDescription] = useState(activity?.description ?? '')
  const [showTitleError, setShowTitleError] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim()) {
      setShowTitleError(true)
      return
    }
    if (busy) return
    setBusy(true)
    const saved = await onSubmit({
      slotId,
      category,
      title: title.trim(),
      description: description.trim(),
    })
    setBusy(false)
    if (saved) onClose()
  }

  return (
    <Modal title={activity ? 'Edit activity' : 'Add an activity'} close={onClose}>
      <form onSubmit={(event) => void submit(event)} className="form-stack" noValidate>
        <label className="field">
          <span className="field__label">Category</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className={inputClass}
          >
            {categories.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">Title</span>
          <input
            required
            maxLength={90}
            value={title}
            aria-invalid={showTitleError}
            onChange={(event) => {
              setTitle(event.target.value)
              if (event.target.value.trim()) setShowTitleError(false)
            }}
            className={inputClass}
          />
          {showTitleError && (
            <span role="alert" className="field__error">
              Give your activity a little name.
            </span>
          )}
          <span className="field__hint">{title.length}/90</span>
        </label>
        <label className="field">
          <span className="field__label">Description (optional)</span>
          <textarea
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={inputClass}
          />
        </label>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : activity ? 'Save activity' : 'Add activity'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

type ActivityUiAction = ActivityAction | 'edit'

const activityCopy: Record<
  Exclude<ActivityAction, 'reopen'> | 'reopen',
  { title: string; text: string; label: string; danger?: boolean }
> = {
  confirm: {
    title: 'Make it a plan?',
    text: 'Confirming this activity will also confirm the slot and cancel ALL other activities in this slot. Everyone can still express interest in the confirmed activity.',
    label: 'Confirm activity',
  },
  close: {
    title: 'Close this activity?',
    text: 'This will also close the slot. Only people already interested will be able to see it, and no new participants can join.',
    label: 'Close activity',
  },
  reopen: {
    title: 'Reopen this activity?',
    text: 'The activity and slot will return to Confirmed. New participants will be able to join again.',
    label: 'Reopen activity',
  },
  cancel: {
    title: 'Cancel this activity?',
    text: 'This activity will be cancelled and no longer appear to visitors.',
    label: 'Cancel activity',
    danger: true,
  },
}

const actionLabels: Record<ActivityUiAction, string> = {
  confirm: 'Confirm',
  edit: 'Edit',
  close: 'Close activity',
  reopen: 'Reopen activity',
  cancel: 'Cancel',
}

export type VisitorInterest = {
  isJoined: (activity: Activity) => boolean
  isBusy: (activity: Activity) => boolean
  onToggle: (activity: Activity) => void
}

function allowedActions(slotStatus: SlotSummary['status'], activity: Activity): ActivityUiAction[] {
  if (slotStatus === 'Cancelled') return []
  if (slotStatus === 'Closed') {
    return activity.status === 'Confirmed' ? ['reopen', 'cancel'] : []
  }
  switch (activity.status) {
    case 'Open':
      return ['confirm', 'edit', 'cancel']
    case 'Confirmed':
      return ['close', 'cancel']
    case 'Closed':
      return ['reopen', 'cancel']
    default:
      return []
  }
}

function ActivityCard({
  activity,
  slotStatus,
  actions,
  interest,
  readOnlyActivities = false,
}: {
  activity: Activity
  slotStatus: SlotSummary['status']
  actions: DashboardActions
  interest?: VisitorInterest
  readOnlyActivities?: boolean
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [statusAction, setStatusAction] = useState<ActivityAction | null>(null)
  const allowed = interest || readOnlyActivities ? [] : allowedActions(slotStatus, activity)
  const joined = interest?.isJoined(activity) ?? false

  const runStatus = async (action: ActivityAction) => {
    const saved = await actions.setActivityStatus({ id: activity.id, action })
    if (saved) setStatusAction(null)
  }

  return (
    <article className={`activity-card${activity.status === 'Cancelled' ? ' is-muted' : ''}`}>
      <div className="activity-card__head">
        <CategoryChip value={activity.category} />
        <StatusChip status={activity.status} />
      </div>
      <h4 className="activity-card__title">{activity.title}</h4>
      {activity.description && <p className="activity-card__description">{activity.description}</p>}
      <div className="activity-card__people">
        {interest || readOnlyActivities ? (
          <AvatarStack
            users={activity.interestedUsers ?? []}
            count={activity.interestedCount}
            max={3}
          />
        ) : null}
        <span className="activity-card__count">
          {activity.interestedCount} {activity.interestedCount === 1 ? 'person' : 'people'} interested
        </span>
      </div>

      {interest ? (
        <Button
          className={`activity-interest${joined ? ' is-joined' : ''}`}
          disabled={interest.isBusy(activity)}
          onClick={() => interest.onToggle(activity)}
        >
          <Icon name={joined ? 'check' : 'plus'} size={16} />
          {joined ? "You're in" : "I'm in"}
        </Button>
      ) : readOnlyActivities ? null : (
        <>
          <InterestedPeople activityId={activity.id} count={activity.interestedCount} />

          {allowed.length > 0 && (
            <div className="activity-card__actions">
              {allowed.map((action) => (
                <Button
                  key={action}
                  variant={action === 'cancel' ? 'secondary' : action === 'confirm' ? 'primary' : 'ghost'}
                  className="button--compact"
                  onClick={() => {
                    if (action === 'edit') setEditOpen(true)
                    else setStatusAction(action)
                  }}
                >
                  {actionLabels[action]}
                </Button>
              ))}
            </div>
          )}
        </>
      )}

      {editOpen && (
        <ActivityModal
          slotId={activity.slotId}
          activity={activity}
          onClose={() => setEditOpen(false)}
          onSubmit={(input) => actions.editActivity(activity.id, input)}
        />
      )}
      {statusAction && (
        <ConfirmDialog
          title={activityCopy[statusAction].title}
          text={activityCopy[statusAction].text}
          confirmLabel={activityCopy[statusAction].label}
          danger={activityCopy[statusAction].danger}
          onConfirm={() => void runStatus(statusAction)}
          onCancel={() => setStatusAction(null)}
        />
      )}
    </article>
  )
}

export function DetailPanel({
  slot,
  actions,
  onClose,
  readOnly = false,
  interest,
  overview,
}: {
  slot: SlotSummary | null
  actions: DashboardActions
  onClose: () => void
  readOnly?: boolean
  interest?: VisitorInterest
  /** Opt-in read-only overview presentation; owner pages keep the existing layout. */
  overview?: { ownerName?: string; isOwn: boolean }
}) {
  const [editSlotOpen, setEditSlotOpen] = useState(false)
  const [cancelSlotOpen, setCancelSlotOpen] = useState(false)
  const [addActivityOpen, setAddActivityOpen] = useState(false)

  const editable = !readOnly && slot?.status === 'Open'
  const badge = slot ? slotDayBadge(slot) : null
  const endDate = slot ? effectiveEndDate(slot) : null

  const cancelSlot = async () => {
    if (!slot) return
    const saved = await actions.cancelSlot(slot.id)
    if (saved) setCancelSlotOpen(false)
  }

  return (
    <div className="detail-panel" aria-label="Slot details">
      <div className="detail-panel__head">
        <span className="detail-panel__eyebrow">
          {readOnly && !overview?.isOwn ? 'A little more detail' : 'Your free time'}
        </span>
        <button
          type="button"
          className="icon-button detail-panel__close"
          aria-label="Close detail"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>

      {!slot ? (
        <p className="detail-column__hint">Choose a slot to see its details.</p>
      ) : (
        <div className="slot-detail">
          <div className="slot-detail__head">
            <span className="slot-detail__time">{formatSlotTime(slot)}</span>
            {badge && <span className="slot-detail__badge">{badge}</span>}
            <StatusChip status={slot.status} />
          </div>
          <p className="detail-panel__date">
            {getDateParts(slot.date).longDate}
            {endDate && endDate !== slot.date ? ` → ${getDateParts(endDate).longDate}` : ''}
          </p>

          {overview ? (
            <>
              <div className="detail-owner">
                <Avatar
                  name={overview.isOwn ? 'You' : overview.ownerName ?? 'Someone'}
                  seed={slot.ownerId}
                  size="small"
                />
                <span className="detail-owner__name u-truncate">
                  {overview.isOwn ? 'You' : overview.ownerName ?? 'Someone'}
                </span>
                {overview.isOwn && <span className="detail-own-badge">Your slot</span>}
              </div>
              <p className="detail-hours">
                <Icon name="clock" size={14} />
                {formatSlotTime(slot)} · {slotDurationLabel(slot)}
              </p>
            </>
          ) : null}

          {editable && (
            <div className="slot-detail__actions">
              <Button
                variant="ghost"
                className="button--compact"
                onClick={() => setEditSlotOpen(true)}
              >
                <Icon name="clock" size={15} />
                Edit slot
              </Button>
              <Button
                variant="ghost"
                className="button--compact button--danger-text"
                onClick={() => setCancelSlotOpen(true)}
              >
                Cancel slot
              </Button>
            </div>
          )}

          <div className="slot-detail__section-title">
            <span>
              {overview
                ? overview.isOwn
                  ? 'What sounds good?'
                  : 'What could we do?'
                : 'Activities'}
            </span>
            <span className="slot-detail__count">{slot.activities.length}</span>
          </div>
          {slot.activities.length === 0 ? (
            <p className="state-note__text">No activities in this slot yet.</p>
          ) : (
            <div className="activity-list">
              {slot.activities.map((activity) => (
                <ActivityCard
                  key={activity.id}
                  activity={activity}
                  slotStatus={slot.status}
                  actions={actions}
                  interest={interest}
                  readOnlyActivities={overview?.isOwn}
                />
              ))}
            </div>
          )}

          {editable && (
            <Button
              variant="secondary"
              className="slot-detail__add"
              onClick={() => setAddActivityOpen(true)}
            >
              <Icon name="plus" size={16} />
              Add an activity
            </Button>
          )}
        </div>
      )}

      {editSlotOpen && slot && (
        <SlotDialog
          title="Edit slot"
          initial={slot}
          onClose={() => setEditSlotOpen(false)}
          onSubmit={(input) => actions.editSlot(slot.id, input)}
        />
      )}
      {addActivityOpen && slot && (
        <ActivityModal
          slotId={slot.id}
          onClose={() => setAddActivityOpen(false)}
          onSubmit={actions.addActivity}
        />
      )}
      {cancelSlotOpen && (
        <ConfirmDialog
          title="Cancel this slot?"
          text="Cancelling this slot will cancel all of its activities. Visitors will no longer see it."
          confirmLabel="Cancel slot"
          danger
          onConfirm={() => void cancelSlot()}
          onCancel={() => setCancelSlotOpen(false)}
        />
      )}
    </div>
  )
}

export function MobileSheet({
  children,
  onClose,
}: {
  children: React.ReactNode
  onClose: () => void
}) {
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    panelRef.current?.querySelector<HTMLElement>('button')?.focus()
    return () => previouslyFocused?.focus()
  }, [])

  return (
    <div
      className="mobile-sheet"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Slot detail"
        className="mobile-sheet__panel"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
          }
        }}
      >
        {children}
      </section>
    </div>
  )
}

export function VisitorsPanel({
  visitors,
  loading,
  error,
  onRetry,
  onBlock,
  showToast,
}: {
  visitors: Visitor[]
  loading: boolean
  error: boolean
  onRetry: () => void
  onBlock: DashboardActions['updateAccess']
  showToast: (text: string) => void
}) {
  const [blockTarget, setBlockTarget] = useState<Visitor | null>(null)

  const fullName = (visitor: NamedUser) => `${visitor.firstName} ${visitor.lastName}`.trim()

  const confirmBlock = async () => {
    if (!blockTarget) return
    const saved = await onBlock({
      id: blockTarget.accessId,
      blocked: true,
      firstName: blockTarget.firstName,
    })
    if (saved) setBlockTarget(null)
  }

  const unblock = async (visitor: Visitor) => {
    const saved = await onBlock({
      id: visitor.accessId,
      blocked: false,
      firstName: visitor.firstName,
    })
    if (saved) showToast(`${fullName(visitor)} has been unblocked.`)
  }

  return (
    <section className="visitors" id="mycalendar-visitors" aria-labelledby="mycalendar-visitors-title">
      <h2 className="visitors__title" id="mycalendar-visitors-title" tabIndex={-1}>
        Your calendar visitors
      </h2>
      <p className="visitors__copy">
        You decide who has a seat at the table. Blocking is private — nobody is notified.
      </p>

      {loading ? (
        <div className="skeleton-list" role="status" aria-label="Loading visitors">
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      ) : error ? (
        <div className="state-note">
          <p>Couldn’t load your visitors.</p>
          <Button variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : visitors.length === 0 ? (
        <p className="state-note__text">No one has access to your calendar yet.</p>
      ) : (
        <ul className="visitors__list">
          {visitors.map((visitor, index) => (
            <li key={`${visitor.accessId}-${index}`} className="visitor-row">
              <Avatar name={fullName(visitor)} seed={visitor.id} size="small" />
              <span className="visitor-row__name u-truncate">{fullName(visitor)}</span>
              <Button
                variant="ghost"
                className="button--compact"
                onClick={() =>
                  visitor.blocked ? void unblock(visitor) : setBlockTarget(visitor)
                }
              >
                {visitor.blocked ? 'Unblock' : 'Block'}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {blockTarget && (
        <ConfirmDialog
          title={`Block ${blockTarget.firstName}?`}
          text={`${fullName(blockTarget)} will no longer have access to your calendar. This is silent — they won't be notified. You can unblock them anytime.`}
          confirmLabel="Block visitor"
          danger
          onConfirm={() => void confirmBlock()}
          onCancel={() => setBlockTarget(null)}
        />
      )}
    </section>
  )
}
