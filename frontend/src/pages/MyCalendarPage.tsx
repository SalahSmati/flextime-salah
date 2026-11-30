import { useEffect, useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import {
  DetailPanel,
  MobileSheet,
  SlotGroupList,
  SlotModal,
  ViewToggle,
  VisitorsPanel,
  WeekGrid,
  WeekStrip,
  type CalendarView,
} from '../components/calendar-parts'
import { Icon } from '../components/Icon'
import { SlotFilters } from '../components/slot-filters'
import { Button, Modal } from '../components/ui'
import { useDashboardActions, useMyCalendar, useSlots } from '../lib/dashboard-queries'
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
  categoryOptionsFromSlots,
  emptySlotFilters,
  filterSlots,
  hasActiveSlotFilters,
  ownerOptionsFromSlots,
  type SlotFilterValues,
} from '../lib/slot-filters'
import type { SlotInput, SlotSummary } from '../lib/types'

const mobileDetailQuery = '(max-width: 1023px)'

function shouldShowMobileDetail(): boolean {
  return (
    typeof window.matchMedia === 'function' && window.matchMedia(mobileDetailQuery).matches
  )
}

export function MyCalendarPage() {
  const { showToast } = useOutletContext<AppShellOutletContext>()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const newRequested = searchParams.get('new') === '1'
  const actions = useDashboardActions(showToast)
  const calendar = useMyCalendar()
  const slotsQuery = useSlots()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileDetail, setMobileDetail] = useState(false)
  const [view, setView] = useState<CalendarView>('List')
  const [filterDate, setFilterDate] = useState<string | null>(null)
  const [slotModalOpen, setSlotModalOpen] = useState(newRequested)
  const [copyFallback, setCopyFallback] = useState<string | null>(null)
  const [filters, setFilters] = useState<SlotFilterValues>(emptySlotFilters)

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

  const newSlotDate = shiftDateKey(today, 1)

  const setFilter = <K extends keyof SlotFilterValues>(key: K, value: SlotFilterValues[K]) => {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  const clearFilters = () => setFilters(emptySlotFilters)

  // Ownership is checked before any user-selected filter so the owner chips can
  // only ever contain slots the current user is allowed to see.
  const baseSlots = useMemo(
    () =>
      (slotsQuery.data ?? [])
        .filter((slot) => slot.date >= minDate && (!user || slot.ownerId === user.id))
        .slice()
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            formatTime(a.start).localeCompare(formatTime(b.start)) ||
            effectiveEndDate(a).localeCompare(effectiveEndDate(b)) ||
            formatTime(a.end).localeCompare(formatTime(b.end)) ||
            a.id.localeCompare(b.id),
        ),
    [slotsQuery.data, minDate, user],
  )
  const categoryOptions = useMemo(() => categoryOptionsFromSlots(baseSlots), [baseSlots])
  const ownerOptions = useMemo(
    () => ownerOptionsFromSlots(baseSlots, { currentUserId: user?.id }),
    [baseSlots, user?.id],
  )
  const slots = useMemo(() => filterSlots(baseSlots, filters), [baseSlots, filters])
  const filtersActive = hasActiveSlotFilters(filters)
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
  const shareUrl = calendar.data?.shareUrl

  useEffect(() => {
    if (!newRequested) return
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [newRequested, searchParams, setSearchParams])

  const chooseSlot = (slot: SlotSummary) => {
    setSelectedId(slot.id)
    setMobileDetail(shouldShowMobileDetail())
  }

  const createSlot = async (input: SlotInput) => {
    const saved = await actions.createSlot(input)
    if (saved) {
      const refreshed = await slotsQuery.refetch()
      const created = refreshed.data?.find(
        (slot) =>
          slot.date === input.date &&
          formatTime(slot.start) === input.start &&
          effectiveEndDate(slot) === input.endDate &&
          formatTime(slot.end) === input.end &&
          (!user || slot.ownerId === user.id),
      )
      if (created) {
        setSelectedId(created.id)
        setMobileDetail(shouldShowMobileDetail())
      }
    }
    return saved
  }

  const copyLink = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      showToast('Private link copied. Send it to your people!')
    } catch {
      setCopyFallback(shareUrl)
    }
  }

  const showVisitors = () => {
    const section = document.getElementById('mycalendar-visitors')
    section?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    section?.querySelector<HTMLElement>('#mycalendar-visitors-title')?.focus()
  }

  return (
    <div className="mycalendar-page">
      <div className="mycalendar-intro">
        <div className="mycalendar-intro__copy">
          <p className="mycalendar-intro__eyebrow">Your time, your possibilities</p>
          <h1>Make a little room.</h1>
          <p className="mycalendar-intro__subtitle">
            A bit of free time. So many ways to spend it.
          </p>
        </div>
        <Button
          className="mycalendar-intro__new"
          onClick={() => setSlotModalOpen(true)}
        >
          <Icon name="plus" size={17} />
          New slot
        </Button>
      </div>

      <section className="invite-banner" aria-label="Private calendar link">
        <Icon name="lock" size={18} className="invite-banner__icon" />
        <div className="invite-banner__info">
          <p className="invite-banner__title">Your calendar, invite-only</p>
          {calendar.isError ? (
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
        </div>
        <div className="invite-banner__actions">
          <Button
            variant="secondary"
            className="button--compact"
            onClick={() => (calendar.isError ? void calendar.refetch() : void copyLink())}
            disabled={!calendar.isError && !shareUrl}
          >
            {calendar.isError ? 'Retry' : 'Copy'}
          </Button>
          <Button variant="secondary" className="button--compact" onClick={showVisitors}>
            <Icon name="people" size={15} />
            Visitors
          </Button>
        </div>
      </section>

      <div className="mycalendar-layout">
        <div className="mycalendar-list">
          <div className="mycalendar-list__head">
            <div className="section-heading">
              <h2>Your availability</h2>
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
            values={filters}
            onCategoryChange={(value) => setFilter('category', value)}
            onStatusChange={(value) => setFilter('status', value)}
            onOwnerChange={(value) => setFilter('owner', value)}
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
              <p>Couldn’t load your slots.</p>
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
                  : 'Nothing planned yet.'}
              </p>
              {!filtersActive && (
                <>
                  <p className="state-note__text">
                    Create a slot to see its date and activities here.
                  </p>
                  <Button variant="secondary" onClick={() => setSlotModalOpen(true)}>
                    Create a slot
                  </Button>
                </>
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
              <SlotGroupList groups={listedGroups} selectedId={selectedId} onSelect={chooseSlot} />
            )
          ) : (
            <WeekGrid
              days={weekDays}
              slots={shownWeekSlots}
              selectedId={selectedId}
              selectedDate={filterDate}
              onSelect={chooseSlot}
            />
          )}
        </div>

        <aside className="mycalendar-detail">
          <DetailPanel
            key={selected?.id ?? 'empty'}
            slot={selected}
            actions={actions}
            onClose={() => setMobileDetail(false)}
          />
        </aside>
      </div>

      <VisitorsPanel
        visitors={calendar.data?.visitors ?? []}
        loading={calendar.isPending}
        error={calendar.isError}
        onRetry={() => void calendar.refetch()}
        onBlock={actions.updateAccess}
        showToast={showToast}
      />

      <Button className="fab mycalendar-fab" aria-label="New slot" onClick={() => setSlotModalOpen(true)}>
        <Icon name="plus" size={22} />
      </Button>

      {mobileDetail && selected && (
        <MobileSheet onClose={() => setMobileDetail(false)}>
          <DetailPanel
            key={selected.id}
            slot={selected}
            actions={actions}
            onClose={() => setMobileDetail(false)}
          />
        </MobileSheet>
      )}

      {slotModalOpen && (
        <SlotModal
          title="New slot"
          minDate={minDate}
          initial={{ date: newSlotDate, endDate: newSlotDate, start: '17:00', end: '19:00' }}
          onClose={() => setSlotModalOpen(false)}
          onSubmit={createSlot}
        />
      )}

      {copyFallback && (
        <Modal title="Copy this link" close={() => setCopyFallback(null)}>
          <p className="confirm-dialog__text">Select and copy your private link:</p>
          <p className="share-url share-url--full">{copyFallback}</p>
          <div className="dialog-actions">
            <Button onClick={() => setCopyFallback(null)}>Done</Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
