export type Status = 'Open' | 'Confirmed' | 'Closed' | 'Cancelled'

/** Emails should never be part of this type. */
export type AuthUser = {
  id: string
  name: string
}

export type Person = {
  id: string
  name: string
}

/** Public profile identity used by interested people and visitors. */
export type NamedUser = {
  id: string
  firstName: string
  lastName: string
}

export type Visitor = NamedUser & {
  accessId: string
  blocked: boolean
}

export type Activity = {
  id: string
  slotId: string
  category: string
  title: string
  description: string
  status: Status
  interestedCount: number
}

export type SlotSummary = {
  id: string
  ownerId: string
  date: string
  start: string
  end: string
  status: Status
  activities: Activity[]
}

export type CalendarSummary = {
  id: string
  owner: Person
  slotCount: number
  shareUrl?: string
}

export type MyCalendar = {
  shareUrl?: string
  visitors: Visitor[]
}

export type SharedCalendar = {
  owner: Person
}

export type SlotInput = {
  date: string
  start: string
  end: string
}

export type ActivityInput = {
  slotId: string
  category: string
  title: string
  description: string
}

export type ActivityAction = 'confirm' | 'close' | 'reopen' | 'cancel'
