import { Icon } from '../components/Icon'
import { Avatar } from '../components/ui'
import { getAccessibleCalendars } from '../lib/api'
import { useApiList } from '../lib/use-api-list'

export function CalendarsPage() {
  const { items: calendars } = useApiList(getAccessibleCalendars)

  return (
    <>
      <div className="section-heading">
        <h2>Your calendars</h2>
        <span className="section-heading__count">{calendars.length}</span>
      </div>
      {calendars.length === 0 ? (
        <div className="state-note">
          <Icon name="link" size={28} />
          <p>Nothing planned yet. Open a private link from a friend to get started.</p>
        </div>
      ) : (
        <div className="calendar-grid">
          {calendars.map((calendar) => (
            <div className="calendar-card" key={calendar.id}>
              <Avatar name={calendar.owner.name} seed={calendar.owner.id} />
              <div className="calendar-card__info">
                <p className="calendar-card__name u-truncate">{calendar.owner.name}</p>
                <p className="calendar-card__copy">{calendar.slotCount} upcoming slots</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
