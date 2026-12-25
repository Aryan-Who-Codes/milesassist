// Clock times at the origin, written like "2026-12-26T08:00".
// They sort like plain text, so "is this in the past?" needs no time zone maths.

import type { IconName } from './icons'

const HOUR_MS = 3_600_000

export const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** What the clock shows in that time zone. */
export function clockAt(when: Date, timeZone: string): string {
  // Swedish dates are written 2026-12-26 08:00
  return new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(when).replace(' ', 'T')
}

/** The next full hour. */
export function nextFullHour(now: Date, timeZone: string): string {
  return clockAt(new Date(now.getTime() + HOUR_MS), timeZone).slice(0, 14) + '00'
}

/** Quick choices for the departure field. */
export function departurePresets(now: Date, timeZone: string): { label: string; value: string; icon: IconName }[] {
  const tomorrow = clockAt(new Date(now.getTime() + 24 * HOUR_MS), timeZone).slice(0, 10)
  return [
    { label: 'Now', value: clockAt(now, timeZone), icon: 'clock' },
    { label: 'In 2 hours', value: clockAt(new Date(now.getTime() + 2 * HOUR_MS), timeZone), icon: 'hourglass' },
    { label: 'Tomorrow 6 AM', value: `${tomorrow}T06:00`, icon: 'sunrise' },
  ]
}

const pad = (number: number) => String(number).padStart(2, '0')

/** A plain date, "2026-12-31" and 1 -> "2027-01-01". It has no clock, so summer time can't get in the way. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00Z`) + days * 24 * HOUR_MS).toISOString().slice(0, 10)
}

/** 0 for Sunday */
export const weekday = (date: string) => new Date(`${date}T00:00Z`).getUTCDay()

/** Every half hour of that day that is still to come. `keep` is in the list too, for a time like 9:41. */
export function timesOn(date: string, nowThere: string, keep = ''): string[] {
  const times = Array.from({ length: 48 }, (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`).filter(
    (time) => `${date}T${time}` >= nowThere,
  )
  return keep.startsWith(date) && !times.includes(keep.slice(11)) ? [...times, keep.slice(11)].sort() : times
}
