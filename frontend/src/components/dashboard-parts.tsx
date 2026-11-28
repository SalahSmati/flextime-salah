import { useState } from 'react'
import { categories } from '../lib/categories'
import type { DashboardActions } from '../lib/dashboard-queries'
import { useInterestedUsers } from '../lib/dashboard-queries'
import type { Activity, ActivityAction, ActivityInput, NamedUser, SlotSummary } from '../lib/types'
import { Icon } from './Icon'
import {
  AvatarStack,
  Button,
  CategoryChip,
  ConfirmDialog,
  inputClass,
  Modal,
  StatusChip,
} from './ui'

const todayKey = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const toTimeInput = (value: string) => (value.length >= 5 ? value.slice(0, 5) : value)

const endError = 'End time needs to be after the start time.'

export type SlotDialogProps = {
  title: string
  initial?: { date: string; start: string; end: string }
  onClose: () => void
  onSubmit: (input: { date: string; start: string; end: string }) => Promise<boolean>
}

export function SlotDialog({ title, initial, onClose, onSubmit }: SlotDialogProps) {
  const [date, setDate] = useState(initial?.date ?? todayKey())
  const [start, setStart] = useState(toTimeInput(initial?.start ?? '09:00'))
  const [end, setEnd] = useState(toTimeInput(initial?.end ?? '10:00'))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)

  const invalid = Boolean(start && end && end <= start)
  const showError = invalid && (submitted || Boolean(start && end))

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitted(true)
    if (!date || !start || !end || invalid || busy) return
    setBusy(true)
    const saved = await onSubmit({ date, start, end })
    setBusy(false)
    if (saved) onClose()
  }

  return (
    <Modal title={title} close={onClose}>
      <form onSubmit={(event) => void submit(event)} className="form-stack" noValidate>
        <label className="field">
          <span className="field__label">Date</span>
          <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
        </label>
        <div className="field-row">
          <label className="field">
            <span className="field__label">From</span>
            <input type="time" required value={start} onChange={(event) => setStart(event.target.value)} className={inputClass} />
          </label>
          <label className="field">
            <span className="field__label">Until</span>
            <input
              type="time"
              required
              value={end}
              aria-invalid={showError}
              onChange={(event) => setEnd(event.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        {showError && (
          <p role="alert" className="field__error">
            {endError}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !date || !start || !end}>
            {busy ? 'Saving…' : 'Save slot'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export type ActivityDialogProps = {
  title: string
  slotId: string
  activity?: Activity
  onClose: () => void
  onSubmit: (input: ActivityInput) => Promise<boolean>
}

export function ActivityDialog({
  title,
  slotId,
  activity,
  onClose,
  onSubmit,
}: ActivityDialogProps) {
  const [category, setCategory] = useState(activity?.category ?? categories[0].key)
  const [titleValue, setTitleValue] = useState(activity?.title ?? '')
  const [description, setDescription] = useState(activity?.description ?? '')
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!titleValue.trim() || busy) return
    setBusy(true)
    const saved = await onSubmit({
      slotId,
      category,
      title: titleValue.trim(),
      description: description.trim(),
    })
    setBusy(false)
    if (saved) onClose()
  }

  return (
    <Modal title={title} close={onClose}>
      <form onSubmit={(event) => void submit(event)} className="form-stack">
        <label className="field">
          <span className="field__label">Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)} className={inputClass}>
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
            value={titleValue}
            onChange={(event) => setTitleValue(event.target.value)}
            className={inputClass}
          />
          <span className="field__hint">{titleValue.length}/90</span>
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
          <Button type="submit" disabled={busy || !titleValue.trim()}>
            {busy ? 'Saving…' : 'Save activity'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function InterestedPeople({ activityId, count }: { activityId: string; count: number }) {
  const [expanded, setExpanded] = useState(false)
  const query = useInterestedUsers(activityId, expanded)
  const users: NamedUser[] = expanded && query.data ? query.data : []

  return (
    <section className="interested">
      <button
        type="button"
        className="interested__toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <Icon name={expanded ? 'down' : 'arrow'} size={15} />
        <span className="u-truncate">Interested people ({count})</span>
      </button>

      {expanded && (
        <div className="interested__body">
          {query.isPending ? (
            <div className="skeleton-list" role="status" aria-label="Loading interested people">
              <span className="skeleton" />
              <span className="skeleton" />
              <span className="skeleton" />
            </div>
          ) : query.isError ? (
            <div className="state-note">
              <p>Couldn’t load interested people.</p>
              <Button variant="secondary" onClick={() => void query.refetch()}>
                Retry
              </Button>
            </div>
          ) : users.length === 0 ? (
            <p className="state-note__text">Your people will show up here.</p>
          ) : (
            <ul className="interested__list">
              {users.map((user, index) => (
                <li key={`${user.id}-${index}`} className="interested__person">
                  <AvatarStack users={[user]} count={1} />
                  <span className="interested__name u-truncate">
                    {user.firstName} {user.lastName}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

type ActivityUiAction = ActivityAction | 'edit'

const actionLabels: Record<ActivityUiAction, string> = {
  confirm: 'Confirm',
  edit: 'Edit',
  cancel: 'Cancel',
  close: 'Close',
  reopen: 'Reopen',
}

function visibleActions(
  slotStatus: SlotSummary['status'],
  activity: Activity,
): ActivityUiAction[] {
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

type ActivityCardProps = {
  activity: Activity
  slotStatus: SlotSummary['status']
  actions: DashboardActions
}

function ActivityCard({ activity, slotStatus, actions }: ActivityCardProps) {
  const [editOpen, setEditOpen] = useState(false)
  const [statusAction, setStatusAction] = useState<ActivityUiAction | null>(null)
  const allowed = visibleActions(slotStatus, activity)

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
      <h4 className="activity-card__title u-truncate">{activity.title}</h4>
      {activity.description && <p className="activity-card__description">{activity.description}</p>}
      <div className="activity-card__people">
        <AvatarStack users={[]} count={activity.interestedCount} />
        <span className="activity-card__count">
          {activity.interestedCount} interested
        </span>
      </div>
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

      {editOpen && (
        <ActivityDialog
          title="Edit activity"
          slotId={activity.slotId}
          activity={activity}
          onClose={() => setEditOpen(false)}
          onSubmit={(input) => actions.editActivity(activity.id, input)}
        />
      )}

      {statusAction === 'confirm' && (
        <ConfirmDialog
          title="Confirm this activity?"
          text="Confirming this activity will cancel all other activities in this slot. Everyone can still express interest in the confirmed activity."
          confirmLabel="Confirm activity"
          onConfirm={() => void runStatus('confirm')}
          onCancel={() => setStatusAction(null)}
        />
      )}
      {statusAction === 'close' && (
        <ConfirmDialog
          title="Close this activity?"
          text="Closing this activity closes its slot. People can still open it again from the confirmed activity."
          confirmLabel="Close activity"
          onConfirm={() => void runStatus('close')}
          onCancel={() => setStatusAction(null)}
        />
      )}
      {statusAction === 'reopen' && (
        <ConfirmDialog
          title="Reopen this activity?"
          text="Reopening this activity also reopens its slot."
          confirmLabel="Reopen activity"
          onConfirm={() => void runStatus('reopen')}
          onCancel={() => setStatusAction(null)}
        />
      )}
      {statusAction === 'cancel' && (
        <ConfirmDialog
          title="Cancel this activity?"
          text="This activity will be cancelled. People who were interested will see it as cancelled."
          confirmLabel="Cancel activity"
          danger
          onConfirm={() => void runStatus('cancel')}
          onCancel={() => setStatusAction(null)}
        />
      )}
    </article>
  )
}

export type SlotDetailProps = {
  slot: SlotSummary
  actions: DashboardActions
}

export function SlotDetail({ slot, actions }: SlotDetailProps) {
  const [editOpen, setEditOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const slotEditable = slot.status === 'Open'

  const cancelSlot = async () => {
    const saved = await actions.cancelSlot(slot.id)
    if (saved) setCancelOpen(false)
  }

  return (
    <div className="slot-detail">
      <div className="slot-detail__head">
        <div className="slot-detail__time">{slot.start.slice(0, 5)}–{slot.end.slice(0, 5)}</div>
        <StatusChip status={slot.status} />
      </div>

      {slotEditable && (
        <div className="slot-detail__actions">
          <Button
            variant="ghost"
            className="button--compact"
            onClick={() => setEditOpen(true)}
          >
            <Icon name="clock" size={15} />
            Edit slot
          </Button>
          <Button
            variant="ghost"
            className="button--compact button--danger-text"
            onClick={() => setCancelOpen(true)}
          >
            Cancel slot
          </Button>
        </div>
      )}

      <div className="slot-detail__section-title">
        <span>Activities</span>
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
            />
          ))}
        </div>
      )}

      {slotEditable && (
        <Button
          variant="secondary"
          className="slot-detail__add"
          onClick={() => setAddOpen(true)}
        >
          <Icon name="plus" size={16} />
          Add an activity
        </Button>
      )}

      {editOpen && (
        <SlotDialog
          title="Edit slot"
          initial={slot}
          onClose={() => setEditOpen(false)}
          onSubmit={(input) => actions.editSlot(slot.id, input)}
        />
      )}
      {addOpen && (
        <ActivityDialog
          title="Add an activity"
          slotId={slot.id}
          onClose={() => setAddOpen(false)}
          onSubmit={actions.addActivity}
        />
      )}
      {cancelOpen && (
        <ConfirmDialog
          title="Cancel this slot?"
          text="This cancels the slot and every activity in it. This can’t be undone."
          confirmLabel="Cancel slot"
          danger
          onConfirm={() => void cancelSlot()}
          onCancel={() => setCancelOpen(false)}
        />
      )}
    </div>
  )
}
