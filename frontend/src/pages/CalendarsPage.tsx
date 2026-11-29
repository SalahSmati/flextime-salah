import { useOutletContext } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Avatar, Button } from '../components/ui'
import { getAccessibleCalendars } from '../lib/api'
import type { AppShellOutletContext } from '../lib/layout-context'
import type { CalendarSummary } from '../lib/types'
import { useApiList } from '../lib/use-api-list'

function slotLabel(count: number) {
  if (count === 0) return 'No upcoming slots'
  return `${count} ${count === 1 ? 'upcoming slot' : 'upcoming slots'}`
}

/** Share URLs may be absolute; show a compact, readable label without the protocol. */
function shareLinkLabel(url: string) {
  try {
    const parsed = new URL(url)
    return `${parsed.host}${parsed.pathname}`
  } catch {
    return url
  }
}

export function CalendarsPage() {
  const { showToast } = useOutletContext<AppShellOutletContext>()
  const { items: calendars, loading, error, reload } = useApiList(getAccessibleCalendars)

  const copyShareUrl = async (calendar: CalendarSummary) => {
    if (!calendar.shareUrl) return
    try {
      await navigator.clipboard.writeText(calendar.shareUrl)
      showToast('Private link copied. Send it to your people!')
    } catch {
      showToast('That link could not be copied. Please try again.')
    }
  }

  return (
    <>
      <div className="section-heading">
        <h2>Your calendars</h2>
        {!loading && !error && (
          <span className="section-heading__count">{calendars.length}</span>
        )}
      </div>

      {loading ? (
        <div className="skeleton-list" role="status" aria-label="Loading calendars">
          <span className="skeleton skeleton--row" />
          <span className="skeleton skeleton--row" />
          <span className="skeleton skeleton--row" />
        </div>
      ) : error ? (
        <div className="state-note">
          <p>Couldn’t load your calendars.</p>
          <Button variant="secondary" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : calendars.length === 0 ? (
        <div className="state-note">
          <Icon name="link" size={28} />
          <p>No calendars shared with you yet.</p>
          <p className="state-note__text">
            Open a private link from a friend and their calendar will appear here.
          </p>
        </div>
      ) : (
        <div className="calendar-grid">
          {calendars.map((calendar) => {
            const headingId = `calendar-owner-${calendar.id}`
            const firstName = calendar.owner.name.split(' ')[0]
            return (
              <article className="calendar-card" key={calendar.id} aria-labelledby={headingId}>
                <div className="calendar-card__head">
                  <Avatar name={calendar.owner.name} seed={calendar.owner.id} />
                  <div className="calendar-card__info">
                    <h3 className="calendar-card__name u-truncate" id={headingId}>
                      {calendar.owner.name}
                    </h3>
                    <p className="calendar-card__copy">
                      <Icon name="calendar" size={13} />
                      <span>{slotLabel(calendar.slotCount)}</span>
                    </p>
                    {calendar.shareUrl && (
                      <a
                        className="calendar-card__link"
                        href={calendar.shareUrl}
                        title={calendar.shareUrl}
                      >
                        <Icon name="link" size={12} />
                        <span className="u-truncate">{shareLinkLabel(calendar.shareUrl)}</span>
                      </a>
                    )}
                  </div>
                </div>

                {calendar.shareUrl && (
                  <div className="calendar-card__actions">
                    <a
                      className="button button--primary calendar-card__open"
                      href={calendar.shareUrl}
                      aria-label={`Open ${calendar.owner.name}’s calendar`}
                    >
                      <span className="u-truncate">Open {firstName}’s calendar</span>
                      <Icon name="arrow" size={15} />
                    </a>
                    <Button
                      variant="secondary"
                      className="button--compact"
                      onClick={() => void copyShareUrl(calendar)}
                      aria-label={`Copy link to ${calendar.owner.name}’s calendar`}
                    >
                      <Icon name="copy" size={14} />
                      Copy link
                    </Button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </>
  )
}
