import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import {
  DetailPanel,
  MobileSheet,
  SlotGroupList,
  ViewToggle,
  WeekGrid,
  WeekStrip,
  type CalendarView,
  type VisitorInterest,
} from '../components/calendar-parts'
import { Icon } from '../components/Icon'
import { Avatar, Button, ConfirmDialog } from '../components/ui'
import { addInterest, archiveAccessibleCalendar, getAccessibleCalendars, removeInterest } from '../lib/api'
import { calendarSharePath } from '../lib/calendar-link'
import { useDashboardActions, useSlots } from '../lib/dashboard-queries'
import {
  formatTime,
  groupSlotsByDate,
  shiftDateKey,
  todayKey,
  weekDateKeys,
} from '../lib/date-format'
import type { AppShellOutletContext } from '../lib/layout-context'
import type { Activity, CalendarSummary } from '../lib/types'
import { useApiList } from '../lib/use-api-list'

const mobileDetailQuery = '(max-width: 1023px)'
const archivedToast = 'Calendar archived. Nobody was notified.'
const invalidLinkError = "That link doesn't look right."

function shouldShowMobileDetail(): boolean {
  return (
    typeof window.matchMedia === 'function' && window.matchMedia(mobileDetailQuery).matches
  )
}

function slotLabel(count: number): string {
  if (count === 0) return 'No upcoming slots'
  return `${count} ${count === 1 ? 'upcoming slot' : 'upcoming slots'}`
}

function fullName(calendar: CalendarSummary): string {
  return calendar.owner.name.trim()
}

/** Accepts a raw token or any link whose last non-empty path segment is the token/slug. */
function tokenFromLink(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null

  let path = trimmed
  try {
    path = new URL(trimmed).pathname
  } catch {
    path = trimmed.split(/[?#]/)[0] ?? ''
  }

  const token = path.split('/').filter(Boolean).pop()
  return token && token !== 'calendar' ? token : null
}

export function OtherCalendarsPage() {
  const { showToast } = useOutletContext<AppShellOutletContext>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const actions = useDashboardActions(showToast)
  const { items: calendars, loading, error, reload } = useApiList(getAccessibleCalendars)
  const slotsQuery = useSlots('visible')

  // The selected owner lives in the URL so shared links can deep-link into a calendar.
  const ownerFromLink = searchParams.get('owner')
  const filterOwner = ownerFromLink ?? 'all'
  const selectOwner = (ownerId: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (ownerId) next.set('owner', ownerId)
    else next.delete('owner')
    setSearchParams(next, { replace: true })
  }
  const [filterDate, setFilterDate] = useState<string | null>(null)
  const [view, setView] = useState<CalendarView>('List')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileDetail, setMobileDetail] = useState(false)
  const [archivedIds, setArchivedIds] = useState<Set<string>>(() => new Set())
  const [archivingIds, setArchivingIds] = useState<Set<string>>(() => new Set())
  const [joinedOverrides, setJoinedOverrides] = useState<Record<string, boolean>>({})
  const [busyInterestId, setBusyInterestId] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<Activity | null>(null)
  const [linkValue, setLinkValue] = useState('')
  const [linkError, setLinkError] = useState(false)

  const today = todayKey()
  const minDate = shiftDateKey(today, -7)
  const weekDays = useMemo(() => weekDateKeys(today), [today])

  const visibleCalendars = useMemo(
    () => calendars.filter((calendar) => !archivedIds.has(calendar.accessId ?? calendar.id)),
    [calendars, archivedIds],
  )

  const slots = useMemo(
    () =>
      (slotsQuery.data ?? [])
        .filter((slot) => slot.date >= minDate && slot.status !== 'Cancelled')
        .filter((slot) => filterOwner === 'all' || slot.ownerId === filterOwner)
        .slice()
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            formatTime(a.start).localeCompare(formatTime(b.start)) ||
            formatTime(a.end).localeCompare(formatTime(b.end)) ||
            a.id.localeCompare(b.id),
        ),
    [slotsQuery.data, minDate, filterOwner],
  )
  const groups = useMemo(() => groupSlotsByDate(slots), [slots])
  const listedGroups = filterDate ? groups.filter((group) => group.date === filterDate) : groups
  const selected = slots.find((slot) => slot.id === selectedId) ?? null

  const isJoined = (activity: Activity) =>
    joinedOverrides[activity.id] ?? Boolean(activity.viewerInterested)
  const interest: VisitorInterest = {
    isJoined,
    isBusy: (activity) => busyInterestId === activity.id,
    onToggle: (activity) => {
      const joined = isJoined(activity)
      if (joined && activity.status === 'Closed') {
        setRemoveTarget(activity)
        return
      }
      void requestInterest(activity, joined)
    },
  }

  const chooseSlot = (slot: (typeof slots)[number]) => {
    setSelectedId(slot.id)
    setMobileDetail(shouldShowMobileDetail())
  }

  const requestInterest = async (activity: Activity, joined: boolean) => {
    if (busyInterestId === activity.id) return
    setBusyInterestId(activity.id)
    try {
      if (joined) await removeInterest(activity.id)
      else await addInterest(activity.id)
      setJoinedOverrides((current) => ({ ...current, [activity.id]: !joined }))
      showToast(joined ? 'Your interest has been removed.' : 'You’re in! Good things are better together.')
    } catch {
      showToast('That change could not be saved. Please try again.')
    } finally {
      setBusyInterestId(null)
    }
  }

  const archive = async (calendar: CalendarSummary) => {
    const accessId = calendar.accessId ?? calendar.id
    if (archivingIds.has(accessId)) return

    setArchivingIds((current) => new Set(current).add(accessId))
    try {
      await archiveAccessibleCalendar(accessId, true)
      setArchivedIds((current) => new Set(current).add(accessId))
      if (filterOwner === calendar.owner.id) selectOwner(null)
      showToast(archivedToast, () => {
        void archiveAccessibleCalendar(accessId, false)
          .then(() => {
            setArchivedIds((current) => {
              const next = new Set(current)
              next.delete(accessId)
              return next
            })
          })
          .catch(() => {
            showToast('That change could not be saved. Please try again.')
          })
      })
    } catch {
      showToast('That change could not be saved. Please try again.')
    } finally {
      setArchivingIds((current) => {
        const next = new Set(current)
        next.delete(accessId)
        return next
      })
    }
  }

  const openLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const token = tokenFromLink(linkValue)
    if (!token) {
      setLinkError(true)
      return
    }
    setLinkError(false)
    navigate(calendarSharePath(token))
  }

  return (
    <div className="othercalendars-page">
      <header className="page-header othercalendars-intro">
        <div className="othercalendars-intro__copy">
          <p className="othercalendars-intro__eyebrow">Good company starts here</p>
          <h1>Your people, their plans.</h1>
          <p className="othercalendars-intro__subtitle">
            The calendars shared with you. Find a moment to connect.
          </p>
        </div>
      </header>

      {loading ? (
        <div className="skeleton-list" role="status" aria-label="Loading calendars">
          <span className="skeleton skeleton--row" />
          <span className="skeleton skeleton--row" />
        </div>
      ) : error ? (
        <div className="state-note">
          <p>Couldn’t load the calendars shared with you.</p>
          <Button variant="secondary" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : visibleCalendars.length === 0 ? (
        <div className="state-note othercalendars-empty">
          <Icon name="link" size={28} />
          <p>Nothing planned yet. Open a private link from a friend to get started.</p>
          <form className="private-link-form" onSubmit={openLink} noValidate>
            <div className="private-link-form__row">
              <input
                className="field__input private-link-form__input"
                type="text"
                value={linkValue}
                placeholder="Paste a private FlexTime link"
                aria-label="Private FlexTime link"
                aria-invalid={linkError}
                onChange={(event) => {
                  setLinkValue(event.target.value)
                  setLinkError(false)
                }}
              />
              <Button type="submit">Open calendar</Button>
            </div>
            {linkError && (
              <p role="alert" className="field__error">
                {invalidLinkError}
              </p>
            )}
          </form>
        </div>
      ) : (
        <>
          <section className="othercalendars-people" aria-label="Shared calendars">
            <div className="calendar-grid calendar-grid--people">
              {visibleCalendars.map((calendar) => {
                const accessId = calendar.accessId ?? calendar.id
                const name = fullName(calendar)
                const headingId = `othercalendar-owner-${calendar.id}`
                const selectedCard = filterOwner === calendar.owner.id
                return (
                  <article
                    className={`calendar-card${selectedCard ? ' is-selected' : ''}`}
                    key={accessId}
                    aria-labelledby={headingId}
                  >
                    <button
                      type="button"
                      className="calendar-card__select"
                      aria-pressed={selectedCard}
                      onClick={() =>
                        selectOwner(filterOwner === calendar.owner.id ? null : calendar.owner.id)
                      }
                    >
                      <Avatar name={name} seed={calendar.owner.id} />
                      <span className="calendar-card__info">
                        <span className="calendar-card__name u-truncate" id={headingId}>
                          {name}
                        </span>
                        <span className="calendar-card__copy">{slotLabel(calendar.slotCount)}</span>
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      className="calendar-card__archive button--compact"
                      disabled={archivingIds.has(accessId)}
                      onClick={() => void archive(calendar)}
                    >
                      <Icon name="archive" size={15} />
                      Archive calendar
                    </Button>
                  </article>
                )
              })}
            </div>
          </section>

          <div className="mycalendar-layout">
            <div className="mycalendar-list">
              <div className="mycalendar-list__head">
                <div className="section-heading">
                  <h2>The days ahead</h2>
                  <span className="section-heading__count">{slots.length}</span>
                </div>
                <ViewToggle
                  view={view}
                  onChange={(next) => {
                    setView(next)
                    setFilterDate(null)
                  }}
                />
              </div>

              <WeekStrip
                days={weekDays}
                selectedDate={filterDate}
                hasSlot={(date) => slots.some((slot) => slot.date === date)}
                onSelect={(date) => setFilterDate((current) => (current === date ? null : date))}
                onClear={() => setFilterDate(null)}
              />

              {slotsQuery.isPending ? (
                <div className="skeleton-list" role="status" aria-label="Loading slots">
                  <span className="skeleton skeleton--row" />
                  <span className="skeleton skeleton--row" />
                </div>
              ) : slotsQuery.isError ? (
                <div className="state-note">
                  <p>Couldn’t load these calendars.</p>
                  <Button variant="secondary" onClick={() => void slotsQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              ) : listedGroups.length === 0 ? (
                <div className="state-note">
                  <Icon name="sun" size={30} />
                  <p>Nothing planned yet. A little free time goes a long way.</p>
                  {filterDate && (
                    <Button variant="secondary" onClick={() => setFilterDate(null)}>
                      Show all dates
                    </Button>
                  )}
                </div>
              ) : view === 'List' ? (
                <SlotGroupList
                  groups={listedGroups}
                  selectedId={selectedId}
                  onSelect={chooseSlot}
                  showOwner
                />
              ) : (
                <WeekGrid
                  days={weekDays}
                  slots={filterDate ? slots.filter((slot) => slot.date === filterDate) : slots}
                  selectedId={selectedId}
                  onSelect={chooseSlot}
                />
              )}
            </div>

            <aside className="mycalendar-detail" aria-label="Slot details">
              <DetailPanel
                key={selected?.id ?? 'empty'}
                slot={selected}
                actions={actions}
                readOnly
                interest={interest}
                onClose={() => setMobileDetail(false)}
              />
            </aside>
          </div>
        </>
      )}

      {mobileDetail && selected && (
        <MobileSheet onClose={() => setMobileDetail(false)}>
          <DetailPanel
            key={selected.id}
            slot={selected}
            actions={actions}
            readOnly
            interest={interest}
            onClose={() => setMobileDetail(false)}
          />
        </MobileSheet>
      )}

      {removeTarget && (
        <ConfirmDialog
          title="Remove your interest?"
          text="This activity is closed. If you remove your interest, you will no longer have access to it."
          confirmLabel="Remove interest"
          danger
          onConfirm={() => {
            void requestInterest(removeTarget, true)
            setRemoveTarget(null)
          }}
          onCancel={() => setRemoveTarget(null)}
        />
      )}
    </div>
  )
}
