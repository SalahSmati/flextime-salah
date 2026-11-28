import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { SlotDetail } from '../components/dashboard-parts'
import { Icon } from '../components/Icon'
import type { AppShellOutletContext } from '../lib/layout-context'
import { useDashboardActions, useMyCalendar, useSlots } from '../lib/dashboard-queries'
import type { SlotSummary, Visitor } from '../lib/types'
import { Avatar, Button, ConfirmDialog, Modal, StatusChip } from '../components/ui'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function dateParts(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, (month ?? 1) - 1, day ?? 1)
  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    day: String(day ?? 1),
    caption: `${months[(month ?? 1) - 1]} ${day ?? 1}`,
  }
}

function groupByDate(slots: SlotSummary[]) {
  const groups: { date: string; slots: SlotSummary[] }[] = []
  for (const slot of slots) {
    const existing = groups.find((group) => group.date === slot.date)
    if (existing) existing.slots.push(slot)
    else groups.push({ date: slot.date, slots: [slot] })
  }
  return groups
}

function formatTime(value: string) {
  return value.length >= 5 ? value.slice(0, 5) : value
}

type VisitorsProps = {
  visitors: Visitor[]
  loading: boolean
  error: boolean
  onRetry: () => void
  onBlock: (input: { id: string; blocked: boolean; firstName: string }) => Promise<boolean>
}

function VisitorsSection({ visitors, loading, error, onRetry, onBlock }: VisitorsProps) {
  const [blockTarget, setBlockTarget] = useState<Visitor | null>(null)

  const confirmBlock = async () => {
    if (!blockTarget) return
    const saved = await onBlock({
      id: blockTarget.accessId,
      blocked: true,
      firstName: blockTarget.firstName,
    })
    if (saved) setBlockTarget(null)
  }

  return (
    <section className="visitors">
      <h2 className="visitors__title">Your calendar visitors</h2>
      <p className="visitors__copy">
        Blocking is silent — they won’t be notified. You can unblock them anytime.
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
              <Avatar
                name={`${visitor.firstName} ${visitor.lastName}`.trim()}
                seed={visitor.id}
                size="small"
              />
              <span className="visitor-row__name u-truncate">
                {visitor.firstName} {visitor.lastName}
              </span>
              <Button
                variant="ghost"
                className="button--compact"
                onClick={() =>
                  visitor.blocked
                    ? void onBlock({
                        id: visitor.accessId,
                        blocked: false,
                        firstName: visitor.firstName,
                      })
                    : setBlockTarget(visitor)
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
          title="Block visitor?"
          text={`Block ${blockTarget.firstName}? They will no longer see your calendar. This is silent — they won't be notified. You can unblock them anytime.`}
          confirmLabel="Block"
          danger
          onConfirm={() => void confirmBlock()}
          onCancel={() => setBlockTarget(null)}
        />
      )}
    </section>
  )
}

export function DashboardPage() {
  const { showToast, openNewSlot } = useOutletContext<AppShellOutletContext>()
  const actions = useDashboardActions(showToast)
  const calendar = useMyCalendar()
  const slotsQuery = useSlots()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [copyFallback, setCopyFallback] = useState<string | null>(null)

  const slots = slotsQuery.data ?? []
  const groups = groupByDate(slots)
  const selected = slots.find((slot) => slot.id === expandedId) ?? null
  const shareUrl = calendar.data?.shareUrl
  const shareError = calendar.isError

  const copyLink = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      showToast('Private link copied. Send it to your people!')
    } catch {
      setCopyFallback(shareUrl)
    }
  }

  return (
    <>
      <header className="page-header">
        <div className="header-row">
          <div className="share-row">
            {shareError ? (
              <span className="share-url share-url--empty u-truncate">
                Couldn’t load your private link.
              </span>
            ) : shareUrl ? (
              <span className="share-url u-truncate" title={shareUrl}>
                {shareUrl}
              </span>
            ) : (
              <span className="share-url share-url--empty u-truncate">
                Private link loading…
              </span>
            )}
            <Button
              variant="secondary"
              className="button--compact"
              onClick={() => (shareError ? void calendar.refetch() : void copyLink())}
              disabled={!shareError && !shareUrl}
            >
              {shareError ? (
                'Retry'
              ) : (
                <>
                  <Icon name="copy" size={15} />
                  Copy
                </>
              )}
            </Button>
          </div>
          <Button onClick={openNewSlot} className="header-new-slot">
            <Icon name="plus" size={17} />
            New slot
          </Button>
        </div>
      </header>

      <div className="dashboard-grid">
        <div className="dashboard-column">
          {slotsQuery.isPending ? (
            <div className="skeleton-list" role="status" aria-label="Loading slots">
              <span className="skeleton skeleton--row" />
              <span className="skeleton skeleton--row" />
              <span className="skeleton skeleton--row" />
            </div>
          ) : slotsQuery.isError ? (
            <div className="state-note">
              <p>Couldn’t load your slots.</p>
              <Button variant="secondary" onClick={() => void slotsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : groups.length === 0 ? (
            <div className="state-note">
              <Icon name="sun" size={30} />
              <p>Nothing planned yet.</p>
            </div>
          ) : (
            <div className="slot-groups">
              {groups.map((group) => {
                const parts = dateParts(group.date)
                return (
                  <section className="date-group" key={group.date}>
                    <div className="date-heading">
                      <div className="date-block">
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
                        const expanded = expandedId === slot.id
                        const interested = slot.activities.reduce(
                          (total, activity) => total + activity.interestedCount,
                          0,
                        )
                        return (
                          <div className="slot-item" key={slot.id}>
                            <button
                              type="button"
                              className={`slot-row${expanded ? ' is-open' : ''}`}
                              aria-expanded={expanded}
                              aria-controls={`slot-detail-${slot.id}`}
                              onClick={() => setExpandedId(expanded ? null : slot.id)}
                            >
                              <span className="slot-row__time">
                                {formatTime(slot.start)}–{formatTime(slot.end)}
                              </span>
                              <StatusChip status={slot.status} />
                              <span className="slot-row__meta">
                                {slot.activities.length}{' '}
                                {slot.activities.length === 1 ? 'activity' : 'activities'}
                              </span>
                              <span className="slot-row__meta">
                                {interested} interested
                              </span>
                              <Icon name="down" size={16} className="slot-row__chevron" />
                            </button>
                            {expanded && (
                              <div className="accordion-panel" id={`slot-detail-${slot.id}`}>
                                <SlotDetail slot={slot} actions={actions} />
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
            </div>
          )}

          <VisitorsSection
            visitors={calendar.data?.visitors ?? []}
            loading={calendar.isPending}
            error={calendar.isError}
            onRetry={() => void calendar.refetch()}
            onBlock={actions.updateAccess}
          />
        </div>

        <aside className="detail-column" aria-label="Selected slot details">
          {selected ? (
            <SlotDetail slot={selected} actions={actions} />
          ) : (
            <p className="detail-column__hint">Choose a slot to see its details.</p>
          )}
        </aside>
      </div>

      {copyFallback && (
        <Modal title="Copy this link" close={() => setCopyFallback(null)}>
          <p className="confirm-dialog__text">Select and copy your private link:</p>
          <p className="share-url share-url--full">{copyFallback}</p>
          <div className="dialog-actions">
            <Button onClick={() => setCopyFallback(null)}>Done</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
