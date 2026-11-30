import { getCategory } from '../lib/categories'
import {
  allSlotFilters,
  hasActiveSlotFilters,
  statusFilters,
  type OwnerFilterOption,
  type SlotFilterValues,
  type StatusFilter,
} from '../lib/slot-filters'

export type SlotFiltersProps = {
  categoryOptions: string[]
  ownerOptions: OwnerFilterOption[]
  values: SlotFilterValues
  onCategoryChange: (category: string) => void
  onStatusChange: (status: StatusFilter) => void
  onOwnerChange: (owner: string) => void
  onClear: () => void
}

/** Compact select-based toolbar shared by the owner and visitor calendar pages. */
export function SlotFilters({
  categoryOptions,
  ownerOptions,
  values,
  onCategoryChange,
  onStatusChange,
  onOwnerChange,
  onClear,
}: SlotFiltersProps) {
  return (
    <div className="slot-filters" role="group" aria-label="Filters">
      <div className="slot-filters__group" role="group" aria-label="Filter by category">
        <label className="slot-filters__field">
          <span className="slot-filters__label">Category</span>
          <select
            className="field__input slot-filters__select"
            aria-label="Category"
            value={values.category}
            onChange={(event) => onCategoryChange(event.target.value)}
          >
            <option value={allSlotFilters}>All categories</option>
            {categoryOptions.map((category) => (
              <option key={category} value={category}>
                {getCategory(category).label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="slot-filters__group" role="group" aria-label="Filter by status">
        <label className="slot-filters__field">
          <span className="slot-filters__label">Status</span>
          <select
            className="field__input slot-filters__select"
            aria-label="Status"
            value={values.status}
            onChange={(event) => onStatusChange(event.target.value as StatusFilter)}
          >
            <option value={allSlotFilters}>All statuses</option>
            {statusFilters.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="slot-filters__group" role="group" aria-label="Filter by owner">
        <label className="slot-filters__field">
          <span className="slot-filters__label">Owner</span>
          <select
            className="field__input slot-filters__select"
            aria-label="Owner"
            value={values.owner}
            onChange={(event) => onOwnerChange(event.target.value)}
          >
            <option value={allSlotFilters}>All owners</option>
            {ownerOptions.map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {hasActiveSlotFilters(values) && (
        <button type="button" className="slot-filters__clear" onClick={onClear}>
          Clear filters
        </button>
      )}
    </div>
  )
}
