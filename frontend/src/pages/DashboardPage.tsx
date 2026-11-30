import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import {
  DetailPanel,
  SlotGroupList,
  WeekStrip,
  type VisitorInterest,
} from '../components/calendar-parts'
import { Icon } from '../components/Icon'
import { Avatar, Button, CategoryChip, ConfirmDialog, PageHeader, StatusChip } from '../components/ui'
import { addInterest, getAccessibleCalendars, removeInterest } from '../lib/api'
import { useDashboardActions, useSlots } from '../lib/dashboard-queries'
import {
  effectiveEndDate,
  formatSlotTime,
  formatTime,
  getDateParts,
  groupSlotsByDate,
  shiftDateKey,
  todayKey,
  weekDateKeys,
} from '../lib/date-format'
import type { AppShellOutletContext } from '../lib/layout-context'
import type { Activity, SlotSummary } from '../lib/types'
import { useApiList } from '../lib/use-api-list'

const mobileDetailQuery = '(max-width: 1023px)'
const removalTitle = 'Remove your interest?'
const removalText =
  'This activity is closed. If you remove your interest, you will no longer have access to it.'

function usesMobileDetail(): boolean {
  return (
    typeof window.matchMedia === 'function' && window.matchMedia(mobileDetailQuery).matches
  )
}

function ownerLabel(slot: SlotSummary, viewerId?: string): string {
  if (viewerId && slot.ownerId === viewerId) return 'You'
  return slot.ownerName?.trim() || 'Someone'
}

function interestedTotal(slot: SlotSummary): number {
  return slot.activities.reduce((total, activity) => total + activity.interestedCount, 0)
}

/** Read-only sheet with focus trap, Escape and body-scroll lock for small screens. */
function DashboardSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const focusable = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      )
    focusable()[0]?.focus()

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [onClose])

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
      >
        {children}
      </section>
    </div>
  )
}

export function DashboardPage() {
  const { showToast } = useOutletContext<AppShellOutletContext>()
  const { user } = useAuth()
  const actions = useDashboardActions(showToast)
  const { items: calendars } = useApiList(getAccessibleCalendars)
  const slotsQuery = useSlots('visible')

  const [filterOwner, setFilterOwner] = useState('all')
  const [filterDate, setFilterDate] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileDetail, setMobileDetail] = useState(false)
  const [joinedOverrides, setJoinedOverrides] = useState<Record<string, boolean>>({})
  const [busyInterestId, setBusyInterestId] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<Activity | null>(null)

  const today = todayKey()
  const minDate = shiftDateKey(today, -7)
  const weekEnd = shiftDateKey(today, 7)
  const weekDays = useMemo(() => weekDateKeys(today), [today])

  // Authorization stays with the API; this is display-only ordering and windowing.
  const slots = useMemo(
    () =>
      (slotsQuery.data ?? [])
        .filter((slot) => slot.date >= minDate && slot.status !== 'Cancelled')
        .slice()
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            formatTime(a.start).localeCompare(formatTime(b.start)) ||
            effectiveEndDate(a).localeCompare(effectiveEndDate(b)) ||
            formatTime(a.end).localeCompare(formatTime(b.end)) ||
            a.id.localeCompare(b.id),
        ),
    [slotsQuery.data, minDate],
  )

  const isJoined = (activity: Activity) =>
    joinedOverrides[activity.id] ?? Boolean(activity.viewerInterested)

  const weekCount = slots.filter((slot) => slot.date >= today && slot.date <= weekEnd).length
  const countMeIn = slots.reduce(
    (total, slot) => total + slot.activities.filter(isJoined).length,
    0,
  )

  const timelineSlots = useMemo(
    () => slots.filter((slot) => filterOwner === 'all' || slot.ownerId === filterOwner),
    [slots, filterOwner],
  )
  const groups = useMemo(() => groupSlotsByDate(timelineSlots), [timelineSlots])
  const listedGroups = filterDate ? groups.filter((group) => group.date === filterDate) : groups
  const selected = slots.find((slot) => slot.id === selectedId) ?? null
  const selectedIsOwn = Boolean(user && selected?.ownerId === user.id)
  const focusSlot = slots.find((slot) => slot.date >= today) ?? null

  async function requestInterest(activity: Activity, joined: boolean) {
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

  const chooseSlot = (slot: SlotSummary) => {
    setSelectedId(slot.id)
    setMobileDetail(usesMobileDetail())
  }
  const closeDetail = useCallback(() => setMobileDetail(false), [])

  const detail = (key?: string) => (
    <DetailPanel
      key={key}
      slot={selected}
      actions={actions}
      readOnly
      interest={selectedIsOwn ? undefined : interest}
      overview={{ ownerName: selected ? ownerLabel(selected, user?.id) : undefined, isOwn: selectedIsOwn }}
      onClose={closeDetail}
    />
  )

  return (
    <div className="dashboard-page">
      <PageHeader
        eyebrow="A little time, a lot of possibility"
        title="Life's better together."
        subtitle="Find the overlap. Make a plan. See your people."
        showShare={false}
      />

      <section className="stats-strip" aria-label="Your overview">
        <div className="stat">
          <span className="stat__icon">
            <Icon name="clock" size={20} />
          </span>
          <span className="stat__body">
            <strong className="stat__value">{weekCount}</strong>
            <span className="stat__label">This week</span>
          </span>
        </div>
        <div className="stat">
          <span className="stat__icon">
            <Icon name="people" size={20} />
          </span>
          <span className="stat__body">
            <strong className="stat__value">{calendars.length}</strong>
            <span className="stat__label">Your circle</span>
          </span>
        </div>
        <div className="stat">
          <span className="stat__icon">
            <Icon name="heart" size={20} />
          </span>
          <span className="stat__body">
            <strong className="stat__value">{countMeIn}</strong>
            <span className="stat__label">Count me in</span>
          </span>
        </div>
      </section>

      <section className="focus-card" aria-label="Next up">
        {focusSlot ? (
          <>
            <div className="focus-card__head">
              <Avatar name={ownerLabel(focusSlot, user?.id)} seed={focusSlot.ownerId} />
              <span className="focus-card__person">
                <span className="focus-card__name">{ownerLabel(focusSlot, user?.id)}</span>
                <span className="focus-card__date">{getDateParts(focusSlot.date).longDate}</span>
              </span>
              <StatusChip status={focusSlot.status} />
            </div>
            <div className="focus-card__meta">
              <span className="focus-card__time">{formatSlotTime(focusSlot)}</span>
              <span className="focus-card__count">
                {focusSlot.activities.length}{' '}
                {focusSlot.activities.length === 1 ? 'activity' : 'activities'}
              </span>
              <span className="focus-card__count">{interestedTotal(focusSlot)} interested</span>
            </div>
            {focusSlot.activities.length > 0 && (
              <div className="focus-card__chips">
                {focusSlot.activities.slice(0, 2).map((activity) => (
                  <CategoryChip key={activity.id} value={activity.category} />
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="focus-card__empty">
            Nothing planned yet. A little free time goes a long way.
          </p>
        )}
        <div className="focus-card__links">
          <Link className="focus-card__link" to="/mycalendar">
            Manage my calendar
          </Link>
          <Link className="focus-card__link" to="/othercalendars">
            Browse people
          </Link>
        </div>
      </section>

      <div className="dashboard-grid">
        <div className="dashboard-column">
          <div className="dashboard-timeline__head">
            <div className="section-heading">
              <h2>The days ahead</h2>
              <span className="section-heading__count">{timelineSlots.length}</span>
            </div>
          </div>

          <div className="owner-filter" role="group" aria-label="Filter by person">
            <button
              type="button"
              className="owner-filter__chip"
              aria-current={filterOwner === 'all' ? 'true' : undefined}
              onClick={() => setFilterOwner('all')}
            >
              All
            </button>
            {calendars.map((calendar) => (
              <button
                key={calendar.accessId ?? calendar.id}
                type="button"
                className="owner-filter__chip"
                aria-current={filterOwner === calendar.owner.id ? 'true' : undefined}
                onClick={() => setFilterOwner(calendar.owner.id)}
              >
                <Avatar name={calendar.owner.name} seed={calendar.owner.id} size="small" />
                <span className="u-truncate">{calendar.owner.name}</span>
              </button>
            ))}
          </div>

          <WeekStrip
            days={weekDays}
            selectedDate={filterDate}
            hasSlot={(date) => timelineSlots.some((slot) => slot.date === date)}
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
              <p>Couldn’t load the bigger picture.</p>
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
          ) : (
            <SlotGroupList
              groups={listedGroups}
              selectedId={selectedId}
              onSelect={chooseSlot}
              showOwner
            />
          )}
        </div>

        <aside className="detail-column dashboard-detail" aria-label="Selected slot details">
          {detail(selected?.id ?? 'empty')}
        </aside>
      </div>

      {mobileDetail && selected && <DashboardSheet onClose={closeDetail}>{detail(selected.id)}</DashboardSheet>}

      {removeTarget && (
        <ConfirmDialog
          title={removalTitle}
          text={removalText}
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
