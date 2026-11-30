import { categories } from './categories'
import type { SlotSummary, Status } from './types'

export const allSlotFilters = 'all' as const

export type StatusFilter = Status | typeof allSlotFilters

export type SlotFilterValues = {
  category: string
  status: StatusFilter
  owner: string
}

export type OwnerFilterOption = {
  id: string
  label: string
}

export const emptySlotFilters: SlotFilterValues = {
  category: allSlotFilters,
  status: allSlotFilters,
  owner: allSlotFilters,
}

export const statusFilters: Status[] = ['Open', 'Confirmed', 'Closed', 'Cancelled']

const categoryKeys = new Set(categories.map((category) => category.key))

/** Only categories actually present in slots are offered, in the canonical category order. */
export function categoryOptionsFromSlots(slots: SlotSummary[]): string[] {
  const present = new Set<string>()
  slots.forEach((slot) => {
    slot.activities.forEach((activity) => {
      if (activity.category) present.add(activity.category)
    })
  })
  const known = categories.filter((category) => present.has(category.key)).map((category) => category.key)
  const unknown = [...present].filter((key) => !categoryKeys.has(key)).sort()
  return [...known, ...unknown]
}

export function ownerOptionsFromSlots(
  slots: SlotSummary[],
  options: { currentUserId?: string; namesById?: Map<string, string> } = {},
): OwnerFilterOption[] {
  const owners = new Map<string, string>()
  slots.forEach((slot) => {
    if (owners.has(slot.ownerId)) return
    const label =
      options.currentUserId && slot.ownerId === options.currentUserId
        ? 'You'
        : options.namesById?.get(slot.ownerId) ?? slot.ownerName?.trim() ?? 'Someone'
    owners.set(slot.ownerId, label)
  })
  return [...owners].map(([id, label]) => ({ id, label }))
}

export function matchesSlotFilters(slot: SlotSummary, filters: SlotFilterValues): boolean {
  return (
    (filters.category === allSlotFilters ||
      slot.activities.some((activity) => activity.category === filters.category)) &&
    (filters.status === allSlotFilters || slot.status === filters.status) &&
    (filters.owner === allSlotFilters || slot.ownerId === filters.owner)
  )
}

export function filterSlots(slots: SlotSummary[], filters: SlotFilterValues): SlotSummary[] {
  return slots.filter((slot) => matchesSlotFilters(slot, filters))
}

export function hasActiveSlotFilters(filters: SlotFilterValues): boolean {
  return (
    filters.category !== allSlotFilters ||
    filters.status !== allSlotFilters ||
    filters.owner !== allSlotFilters
  )
}
