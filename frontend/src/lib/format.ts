export function formatMiles(miles: number): string {
  return `${Math.round(miles).toLocaleString('en-US')} mi`
}

export function formatPounds(pounds: number): string {
  return `${Math.round(pounds).toLocaleString('en-US')} lb`
}

/** 4500 -> "1 h 15 min", like format_duration in the backend */
export const wholeMinutes = (seconds: number) => Math.round(seconds / 60)

export function formatDuration(seconds: number): string {
  const minutes = wholeMinutes(seconds)
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}

const format = (when: string | number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', options).format(new Date(when))

const DAY_AND_TIME = { weekday: 'short', hour: 'numeric', minute: '2-digit' } as const

/** "Sat, 6:00 AM CST" */
export function formatTime(iso: string, timeZone: string): string {
  return format(iso, { ...DAY_AND_TIME, timeZone, timeZoneName: 'short' })
}

/** "Sat, 6:00 AM", for tables that name the time zone in the header */
export function formatClock(iso: string, timeZone: string): string {
  return format(iso, { ...DAY_AND_TIME, timeZone })
}

/** `hour` hours after the departure: "Sat, Dec 26, 6:00 AM CST" */
export function formatSliderTime(departureUtc: string, hour: number, timeZone: string): string {
  return format(Date.parse(departureUtc) + hour * 3_600_000, {
    ...DAY_AND_TIME,
    month: 'short',
    day: 'numeric',
    timeZone,
    timeZoneName: 'short',
  })
}

/** `hour` hours after the departure, as short as it gets: "Sat 6 AM" */
export function formatTick(departureUtc: string, hour: number, timeZone: string): string {
  const when = Date.parse(departureUtc) + hour * 3_600_000
  const time = format(when, { hour: 'numeric', minute: '2-digit', timeZone }).replace(':00', '')
  return `${format(when, { weekday: 'short', timeZone })} ${time}`
}

/** Only the town of an address: "1600 Main St, Denver, CO 80239" -> "Denver, CO". A town stays as it is. */
export function townOf(place: string): string {
  const parts = place.split(', ')
  return parts.length > 2
    ? parts
        .slice(-2)
        .join(', ')
        .replace(/ \d{5}(-\d{4})?$/, '')
    : place
}

/** A clock time as typed, "2026-12-26T08:00" -> "Sat, Dec 26, 8:00 AM" */
export function formatTyped(clock: string): string {
  return format(clock, { ...DAY_AND_TIME, month: 'short', day: 'numeric' })
}

/** "2026-12-26" -> "Dec 26", or "Saturday, December 26" */
export function formatDay(date: string, long = false): string {
  return format(`${date}T00:00`, long ? { weekday: 'long', month: 'long', day: 'numeric' } : { month: 'short', day: 'numeric' })
}

/** "2026-12-01" -> "December 2026" */
export function formatMonth(date: string): string {
  return format(`${date}T00:00`, { month: 'long', year: 'numeric' })
}

/** "2026-12-26T08:00" -> "8:00 AM" */
export function formatTimeOnly(clock: string): string {
  return format(clock, { hour: 'numeric', minute: '2-digit' })
}

/** "Central Time", or "CT" */
export function zoneName(timeZone: string, style: 'longGeneric' | 'shortGeneric' = 'longGeneric'): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: style }).formatToParts()
  return parts.find((part) => part.type === 'timeZoneName')?.value ?? timeZone
}

/** In light wind the forecast's gusts can be a bit lower than its steady wind, and "2 mph, gusts to 1.8" looks like a mistake. */
export function formatWind(wind: number, gust: number): string {
  return `Wind ${wind} mph, ${gust > wind ? `gusts to ${gust}` : 'no stronger gusts'}`
}
