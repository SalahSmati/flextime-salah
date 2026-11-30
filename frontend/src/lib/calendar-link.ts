/** Public calendar links use the owner's slugified name plus the share token. */
export function calendarSharePath(slugOrToken: string): string {
  return `/calendar/${encodeURIComponent(slugOrToken)}`
}

export function calendarShareUrl(slugOrToken: string): string {
  return `${window.location.origin}${calendarSharePath(slugOrToken)}`
}

export function otherCalendarsPath(ownerId: string): string {
  return `/othercalendars?owner=${encodeURIComponent(ownerId)}`
}

/** Fallback for API responses that only provide the raw share token. */
export function calendarSlugFromName(name: string, token: string): string {
  const slugPart = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  const parts = name.trim().split(/\s+/)
  const first = slugPart(parts[0] ?? '') || 'user'
  const last = slugPart(parts.slice(1).join(' ')) || 'calendar'
  return `${first}-${last}-${token}`
}
