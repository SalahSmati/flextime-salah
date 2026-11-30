import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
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
import { SlotFilters } from '../components/slot-filters'
import { Avatar, Button, ConfirmDialog } from '../components/ui'
import {
  addInterest,
  ApiError,
  archiveAccessibleCalendar,
  getOtherCalendars,
  removeInterest,
} from '../lib/api'
import { calendarSharePath } from '../lib/calendar-link'
import { useDashboardActions, useSlots } from '../lib/dashboard-queries'
import {
  effectiveEndDate,
  formatTime,
  groupSlotsByDate,
  shiftDateKey,
  todayKey,
  weekDateKeys,
} from '../lib/date-format'
import type { AppShellOutletContext } from '../lib/layout-context'
import {
  allSlotFilters,
  categoryOptionsFromSlots,
  filterSlots,
  hasActiveSlotFilters,
  ownerOptionsFromSlots,
  type StatusFilter,
} from '../lib/slot-filters'
import type { Activity, CalendarSummary, SlotSummary } from '../lib/types'
import { useApiList } from '../lib/use-api-list'

const mobileDetailQuery = '(max-width: 1023px)'
const archivedToast = 'Calendar archived. Nobody was notified.'
const unarchivedToast = 'Calendar restored.'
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

function calendarLabel(calendar: CalendarSummary, viewerId?: string): string {
  if (calendar.isSelf || (viewerId && calendar.owner.id === viewerId)) return 'You'
  return calendar.owner.name.trim()
}

function slotOwnerLabel(slot: SlotSummary, viewerId?: string): string {
  if (viewerId && slot.ownerId === viewerId) return 'You'
  return slot.ownerName?.trim() || 'Someone'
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
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const actions = useDashboardActions(showToast)
  const { items: calendars, loading, error, reload } = useApiList(getOtherCalendars)
  const slotsQuery = useSlots('visible')

  // The selected owner lives in the URL so shared links can deep-link into a calendar.
  const ownerFromLink = searchParams.get('owner')
  const filterOwner = ownerFromLink ?? allSlotFilters
  const selectOwner = (ownerId: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (ownerId) next.set('owner', ownerId)
    else next.delete('owner')
    setSearchParams(next, { replace: true })
  }
  const [filterCategory, setFilterCategory] = useState<string>(allSlotFilters)
  const [filterStatus, setFilterStatus] = useState<StatusFilter>(allSlotFilters)
  const [filterDate, setFilterDate] = useState<string | null>(null)
  const [view, setView] = useState<CalendarView>('List')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileDetail, setMobileDetail] = useState(false)
  const [archiveOverrides, setArchiveOverrides] = useState<Record<string, boolean>>({})
  const [busyArchiveIds, setBusyArchiveIds] = useState<Set<string>>(() => new Set())
  const [joinedOverrides, setJoinedOverrides] = useState<Record<string, boolean>>({})
  const [busyInterestId, setBusyInterestId] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<Activity | null>(null)
  const [linkValue, setLinkValue] = useState('')
  const [linkError, setLinkError] = useState(false)

  const today = todayKey()
  // The last-7-days rule still applies to both views; week navigation changes which
  // in-range dates are visible, not which slots are allowed.
  const minDate = shiftDateKey(today, -7)
  const [weekStart, setWeekStart] = useState(() => weekDateKeys(today)[0])
  const weekDays = useMemo(() => weekDateKeys(weekStart), [weekStart])

  const changeWeek = (days: number) => {
    setWeekStart((current) => shiftDateKey(current, days))
    setFilterDate(null)
  }

  const goToThisWeek = () => {
    setWeekStart(weekDateKeys(today)[0])
    setFilterDate(null)
  }

  const calendarAccessId = (calendar: CalendarSummary) => calendar.accessId ?? calendar.id
  const visibleCalendars = useMemo(
    () =>
      calendars.filter((calendar) => {
        const accessId = calendar.accessId ?? calendar.id
        return !(archiveOverrides[accessId] ?? Boolean(calendar.archivedByVisitor))
      }),
    [calendars, archiveOverrides],
  )

  const peopleCalendars = useMemo(
    () =>
      visibleCalendars.filter(
        (calendar) => !(calendar.isSelf || (user && calendar.owner.id === user.id)),
      ),
    [visibleCalendars, user],
  )
  const archivedCalendars = useMemo(
    () =>
      calendars.filter((calendar) => {
        const accessId = calendar.accessId ?? calendar.id
        return archiveOverrides[accessId] ?? Boolean(calendar.archivedByVisitor)
      }),
    [calendars, archiveOverrides],
  )

  // Cancelled slots stay hidden unless the visitor explicitly asks for them.
  // Owner options ignore the current owner selection so visitors can switch owners.
  const ownerScopedSlots = useMemo(
    () =>
      (slotsQuery.data ?? [])
        .filter(
          (slot) =>
            slot.date >= minDate &&
            (filterStatus === 'Cancelled' || slot.status !== 'Cancelled'),
        )
        .slice()
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            formatTime(a.start).localeCompare(formatTime(b.start)) ||
            effectiveEndDate(a).localeCompare(effectiveEndDate(b)) ||
            formatTime(a.end).localeCompare(formatTime(b.end)) ||
            a.id.localeCompare(b.id),
        ),
    [slotsQuery.data, minDate, filterStatus],
  )
  const baseSlots = useMemo(
    () =>
      ownerScopedSlots.filter(
        (slot) => filterOwner === allSlotFilters || slot.ownerId === filterOwner,
      ),
    [ownerScopedSlots, filterOwner],
  )
  const categoryOptions = useMemo(() => categoryOptionsFromSlots(baseSlots), [baseSlots])
  const ownerOptions = useMemo(
    () =>
      ownerOptionsFromSlots(ownerScopedSlots, {
        currentUserId: user?.id,
        namesById: new Map(
          visibleCalendars.map((calendar) => [
            calendar.owner.id,
            calendarLabel(calendar, user?.id),
          ]),
        ),
      }),
    [ownerScopedSlots, visibleCalendars, user?.id],
  )
  const slots = useMemo(
    () =>
      filterSlots(baseSlots, {
        category: filterCategory,
        status: filterStatus,
        owner: filterOwner,
      }),
    [baseSlots, filterCategory, filterStatus, filterOwner],
  )
  const filtersActive = hasActiveSlotFilters({
    category: filterCategory,
    status: filterStatus,
    owner: filterOwner,
  })

  const clearFilters = () => {
    setFilterCategory(allSlotFilters)
    setFilterStatus(allSlotFilters)
    selectOwner(null)
  }

  const groups = useMemo(() => groupSlotsByDate(slots), [slots])
  const listedGroups = filterDate ? groups.filter((group) => group.date === filterDate) : groups
  const weekSlots = useMemo(
    () => slots.filter((slot) => weekDays.includes(slot.date)),
    [slots, weekDays],
  )
  const shownWeekSlots = filterDate
    ? weekSlots.filter((slot) => slot.date === filterDate)
    : weekSlots
  const selected = slots.find((slot) => slot.id === selectedId) ?? null
  const selectedIsOwn = Boolean(user && selected?.ownerId === user.id)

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
    } catch (error) {
      showToast(
        error instanceof ApiError && error.message.trim()
          ? error.message
          : 'That change could not be saved. Please try again.',
      )
    } finally {
      setBusyInterestId(null)
    }
  }

  const applyArchiveChange = async (accessId: string, archived: boolean) => {
    await archiveAccessibleCalendar(accessId, archived)
    setArchiveOverrides((current) => ({ ...current, [accessId]: archived }))
  }

  const finishArchiveChange = (accessId: string) => {
    setBusyArchiveIds((current) => {
      const next = new Set(current)
      next.delete(accessId)
      return next
    })
  }

  const archive = async (calendar: CalendarSummary) => {
    const accessId = calendarAccessId(calendar)
    if (busyArchiveIds.has(accessId)) return

    setBusyArchiveIds((current) => new Set(current).add(accessId))
    try {
      await applyArchiveChange(accessId, true)
      if (filterOwner === calendar.owner.id) selectOwner(null)
      showToast(archivedToast, () => {
        void applyArchiveChange(accessId, false)
          .then(() => showToast(unarchivedToast))
          .catch(() => {
            showToast('That change could not be saved. Please try again.')
          })
      })
    } catch {
      showToast('That change could not be saved. Please try again.')
    } finally {
      finishArchiveChange(accessId)
    }
  }

  const unarchive = async (calendar: CalendarSummary) => {
    const accessId = calendarAccessId(calendar)
    if (busyArchiveIds.has(accessId)) return

    setBusyArchiveIds((current) => new Set(current).add(accessId))
    try {
      await applyArchiveChange(accessId, false)
      showToast(unarchivedToast)
    } catch {
      showToast('That change could not be saved. Please try again.')
    } finally {
      finishArchiveChange(accessId)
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

  const detail = (key?: string) => (
    <DetailPanel
      key={key}
      slot={selected}
      actions={actions}
      readOnly
      interest={selectedIsOwn ? undefined : interest}
      overview={{
        ownerName: selected ? slotOwnerLabel(selected, user?.id) : undefined,
        isOwn: selectedIsOwn,
      }}
      onClose={() => setMobileDetail(false)}
    />
  )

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
      ) : calendars.length === 0 ? (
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
          {peopleCalendars.length > 0 && (
            <section className="othercalendars-people" aria-label="Shared calendars">
              <div className="calendar-grid calendar-grid--people">
              {peopleCalendars.map((calendar) => {
                const accessId = calendar.accessId ?? calendar.id
                const name = calendarLabel(calendar, user?.id)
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
                      disabled={busyArchiveIds.has(accessId)}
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
          )}

          {archivedCalendars.length > 0 && (
            <section
              className="othercalendars-people othercalendars-archived"
              aria-label="Archived calendars"
            >
              <div className="section-heading">
                <h2>Archived calendars</h2>
                <span className="section-heading__count">{archivedCalendars.length}</span>
              </div>
              <div className="calendar-grid calendar-grid--people">
                {archivedCalendars.map((calendar) => {
                  const accessId = calendarAccessId(calendar)
                  const name = calendarLabel(calendar, user?.id)
                  const headingId = `othercalendar-archived-${calendar.id}`
                  return (
                    <article
                      className="calendar-card calendar-card--archived"
                      key={accessId}
                      aria-labelledby={headingId}
                    >
                      <div className="calendar-card__select">
                        <Avatar name={name} seed={calendar.owner.id} />
                        <span className="calendar-card__info">
                          <span className="calendar-card__name u-truncate" id={headingId}>
                            {name}
                          </span>
                          <span className="calendar-card__copy">
                            {slotLabel(calendar.slotCount)} · Archived
                          </span>
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        className="calendar-card__unarchive button--compact"
                        disabled={busyArchiveIds.has(accessId)}
                        onClick={() => void unarchive(calendar)}
                      >
                        <Icon name="back" size={15} />
                        Unarchive calendar
                      </Button>
                    </article>
                  )
                })}
              </div>
            </section>
          )}

          <div className="mycalendar-layout">
            <div className="mycalendar-list">
              <div className="mycalendar-list__head">
                <div className="section-heading">
                  <h2>The days ahead</h2>
                  <span className="section-heading__count">
                    {view === 'Week' ? weekSlots.length : slots.length}
                  </span>
                </div>
                <ViewToggle
                  view={view}
                  onChange={(next) => {
                    setView(next)
                    setFilterDate(null)
                  }}
                />
              </div>

              <SlotFilters
                categoryOptions={categoryOptions}
                ownerOptions={ownerOptions}
                values={{
                  category: filterCategory,
                  status: filterStatus,
                  owner: filterOwner,
                }}
                onCategoryChange={setFilterCategory}
                onStatusChange={setFilterStatus}
                onOwnerChange={(owner) => selectOwner(owner === allSlotFilters ? null : owner)}
                onClear={clearFilters}
              />

              <WeekStrip
                days={weekDays}
                selectedDate={filterDate}
                hasSlot={(date) => slots.some((slot) => slot.date === date)}
                onSelect={(date) => setFilterDate((current) => (current === date ? null : date))}
                onClear={() => setFilterDate(null)}
                onPreviousWeek={() => changeWeek(-7)}
                onNextWeek={() => changeWeek(7)}
                onThisWeek={goToThisWeek}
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
              ) : slots.length === 0 ? (
                <div className="state-note">
                  <Icon name="sun" size={30} />
                  <p>
                    {filtersActive
                      ? 'No slots match these filters. Try clearing your filters.'
                      : 'Nothing planned yet. A little free time goes a long way.'}
                  </p>
                  {filterDate && (
                    <Button variant="secondary" onClick={() => setFilterDate(null)}>
                      Show all dates
                    </Button>
                  )}
                </div>
              ) : view === 'List' ? (
                listedGroups.length === 0 ? (
                  <div className="state-note">
                    <Icon name="sun" size={30} />
                    <p>Nothing on this day.</p>
                    <Button variant="secondary" onClick={() => setFilterDate(null)}>
                      Show all dates
                    </Button>
                  </div>
                ) : (
                  <SlotGroupList
                    groups={listedGroups}
                    selectedId={selectedId}
                    onSelect={chooseSlot}
                    showOwner
                    ownerLabel={(slot) => slotOwnerLabel(slot, user?.id)}
                  />
                )
              ) : (
                <WeekGrid
                  days={weekDays}
                  slots={shownWeekSlots}
                  selectedId={selectedId}
                  selectedDate={filterDate}
                  onSelect={chooseSlot}
                  showOwner
                  ownerLabel={(slot) => slotOwnerLabel(slot, user?.id)}
                />
              )}
            </div>

            <aside className="mycalendar-detail" aria-label="Slot details">
              {detail(selected?.id ?? 'empty')}
            </aside>
          </div>
        </>
      )}

      {mobileDetail && selected && (
        <MobileSheet onClose={() => setMobileDetail(false)}>{detail(selected.id)}</MobileSheet>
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
