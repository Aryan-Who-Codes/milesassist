import type { Plan } from '../api/types'
import { requiredBreaks } from './breaks'
import { formatMiles } from './format'
import { riskVerdict } from './notes'

const HOUR_MS = 3_600_000
export const REMINDER_HOURS = 1

/** A trip that starts within the hour needs no reminder: the plan is on the screen. */
export const canRemind = (plan: Plan, now: number) => Date.parse(plan.departure_utc) - now > REMINDER_HOURS * HOUR_MS

const stamp = (time: string | number) => new Date(time).toISOString().replace(/[-:]|\.\d+/g, '') // 20270110T140000Z
const escaped = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

/** The format allows 75 bytes in a line. A longer one goes on in the next, after a space. */
function folded(line: string): string {
  const parts = ['']
  let bytes = 0
  for (const letter of line) {
    const size = new TextEncoder().encode(letter).length
    if (bytes + size > 74) {
      parts.push('')
      bytes = 0
    }
    parts[parts.length - 1] += letter
    bytes += size
  }
  return parts.join('\r\n ')
}

/**
 * The trip as a calendar file (RFC 5545) with one reminder. The calendar of the phone does the reminding, so there is no account and
 * nothing is stored on a server. The link in it plans the trip again, with the weather of that moment.
 */
export function calendarFile(plan: Plan, link: string): string {
  const { origin, destination, departure_utc, generated_at, recommendation } = plan
  const [best] = plan.routes
  const arrival = requiredBreaks(best)?.arrival ?? best.arrival_utc
  const answer = recommendation.do_not_travel ? 'Do not travel at this time.' : `Take ${best.label}.`
  const about = [
    `Check the weather again before you leave: ${link}`,
    `When you planned it: ${answer} ${riskVerdict(best)}`,
    `${formatMiles(best.distance_miles)}, ${best.duration_label} of driving.`,
  ].join('\n')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MilesAssist//Trip//EN',
    'BEGIN:VEVENT',
    `UID:${stamp(departure_utc)}-${stamp(generated_at)}@milesassist`,
    `DTSTAMP:${stamp(generated_at)}`,
    `DTSTART:${stamp(departure_utc)}`,
    `DTEND:${stamp(arrival)}`,
    `SUMMARY:${escaped(`Drive ${origin.label} to ${destination.label}`)}`,
    `LOCATION:${escaped(origin.label)}`,
    `DESCRIPTION:${escaped(about)}`,
    `URL:${link}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `TRIGGER:-PT${REMINDER_HOURS}H`,
    `DESCRIPTION:${escaped(`You leave ${origin.label} in ${REMINDER_HOURS} hour. Check the weather again.`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(folded).join('\r\n') + '\r\n'
}
