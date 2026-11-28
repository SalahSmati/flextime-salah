export type Status = 'Open' | 'Confirmed' | 'Closed' | 'Cancelled'

/** Emails should never be part of this type. */
export type AuthUser = {
  id: string
  name: string
  color?: string
}

export type Person = {
  id: string
  name: string
  color?: string
}

export type CalendarSummary = {
  id: string
  owner: Person
  slotCount: number
  shareUrl?: string
}

export type SlotSummary = {
  id: string
  ownerId: string
  date: string
  start: string
  end: string
  status: Status
}

export type SharedCalendar = {
  owner: Person
}
