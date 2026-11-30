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
  /** Viewer-specific fields supplied by the API when available. */
  viewerInterested?: boolean
  interestedUsers?: NamedUser[]
}

export type SlotSummary = {
  id: string
  ownerId: string
  /** Display name supplied by the API; always first_name + last_name only. */
  ownerName?: string
  /** Start date key (YYYY-MM-DD). End dates may differ for overnight slots. */
  date: string
  start: string
  /** End date key (YYYY-MM-DD); legacy slots fall back to `date`. */
  endDate: string
  end: string
  status: Status
  activities: Activity[]
}

export type CalendarSummary = {
  id: string
  owner: Person
  slotCount: number
  shareUrl?: string
  accessId?: string
  archivedByVisitor?: boolean
  /** True for the synthesized self-calendar entry returned by the accessible API. */
  isSelf?: boolean
}

export type MyCalendar = {
  shareUrl?: string
  visitors: Visitor[]
}

export type SharedCalendar = {
  owner: Person
  shareSlug?: string
  shareToken?: string
}

export type SlotInput = {
  date: string
  start: string
  /** Defaults to `date` for same-day slots. */
  endDate: string
  end: string
}

export type ActivityInput = {
  slotId: string
  category: string
  title: string
  description: string
}

export type ActivityAction = 'confirm' | 'close' | 'reopen' | 'cancel'
