import { useOutletContext } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Button, StatusChip } from '../components/ui'
import { useSlots } from '../lib/dashboard-queries'
import type { AppShellOutletContext } from '../lib/layout-context'

export function MyCalendarPage() {
  const { openNewSlot } = useOutletContext<AppShellOutletContext>()
  const slots = useSlots()
  const items = slots.data ?? []

  return (
    <>
      <div className="section-heading">
        <h2>Your availability</h2>
        <span className="section-heading__count">{items.length}</span>
        <Button variant="secondary" className="section-heading__action" onClick={openNewSlot}>
          <Icon name="plus" size={16} />
          New slot
        </Button>
      </div>

      {slots.isPending ? (
        <div className="skeleton-list" role="status" aria-label="Loading slots">
          <span className="skeleton skeleton--row" />
        </div>
      ) : slots.isError ? (
        <div className="state-note">
          <p>Couldn’t load your slots.</p>
          <Button variant="secondary" onClick={() => void slots.refetch()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="state-note">
          <p>Nothing planned yet.</p>
          <Button variant="secondary" onClick={openNewSlot}>
            Create a slot
          </Button>
        </div>
      ) : (
        <div className="slot-rows">
          {items.map((slot) => (
            <div className="slot-row slot-row--static" key={slot.id}>
              <span className="slot-row__time">
                {slot.start.slice(0, 5)}–{slot.end.slice(0, 5)}
              </span>
              <StatusChip status={slot.status} />
              <span className="slot-row__meta">
                {slot.activities.length}{' '}
                {slot.activities.length === 1 ? 'activity' : 'activities'}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
