import { useId } from 'react'
import { slotTimeError, type SlotTimes } from '../lib/date-format'
import { inputClass } from './ui'

/**
 * Shared date/time inputs for creating or editing a slot.
 * Visible labels stay compact ("Date", "From", "Until") while hidden aliases give the
 * fields explicit accessible names ("Start date", "Start time", "End time").
 */
export function SlotFields({
  value,
  onChange,
  minDate,
  submitted = false,
}: {
  value: SlotTimes
  onChange: (value: SlotTimes) => void
  minDate?: string
  submitted?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const startDateLabelId = `slot-start-date-label-${uid}`
  const startTimeLabelId = `slot-start-time-label-${uid}`
  const endTimeLabelId = `slot-end-time-label-${uid}`
  const error = slotTimeError(value)
  const allFilled = Boolean(value.date && value.endDate && value.start && value.end)
  const showError = Boolean(error) && (submitted || allFilled)
  const update = (patch: Partial<SlotTimes>) => onChange({ ...value, ...patch })

  return (
    <>
      <div className="field-row">
        <label className="field">
          <span className="field__label">Date</span>
          <input
            id={`slot-start-date-${uid}`}
            type="date"
            required
            min={minDate}
            value={value.date}
            aria-labelledby={startDateLabelId}
            aria-invalid={showError}
            onChange={(event) => update({ date: event.target.value })}
            className={inputClass}
          />
        </label>
        <span id={startDateLabelId} className="u-visually-hidden">
          Start date
        </span>
        <label className="field">
          <span className="field__label">End date</span>
          <input
            id={`slot-end-date-${uid}`}
            type="date"
            required
            min={value.date || minDate}
            value={value.endDate}
            aria-invalid={showError}
            onChange={(event) => update({ endDate: event.target.value })}
            className={inputClass}
          />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span className="field__label">From</span>
          <input
            id={`slot-start-time-${uid}`}
            type="time"
            required
            value={value.start}
            aria-labelledby={startTimeLabelId}
            aria-invalid={showError}
            onChange={(event) => update({ start: event.target.value })}
            className={inputClass}
          />
        </label>
        <span id={startTimeLabelId} className="u-visually-hidden">
          Start time
        </span>
        <label className="field">
          <span className="field__label">Until</span>
          <input
            id={`slot-end-time-${uid}`}
            type="time"
            required
            value={value.end}
            aria-labelledby={endTimeLabelId}
            aria-invalid={showError}
            onChange={(event) => update({ end: event.target.value })}
            className={inputClass}
          />
        </label>
        <span id={endTimeLabelId} className="u-visually-hidden">
          End time
        </span>
      </div>
      {showError && error && (
        <p role="alert" className="field__error">
          {error}
        </p>
      )}
    </>
  )
}
