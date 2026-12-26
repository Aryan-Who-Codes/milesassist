import { expect, it } from 'vitest'
import { makePlan } from '../test/plan'
import { calendarFile, canRemind, googleCalendarLink } from './calendar'

const plan = makePlan() // leaves on 2027-01-10 at 14:00 UTC
const LINK = `https://example.com/#from=Rushville, IL@40,-90&note=${'long'.repeat(40)}`

it('puts the trip in a calendar file with one reminder and the link', () => {
  const file = calendarFile(plan, LINK)
  const lines = file.replaceAll('\r\n ', '').split('\r\n')
  expect(lines).toContain('DTSTART:20270110T140000Z')
  expect(lines).toContain('DTEND:20270110T160000Z')
  expect(lines).toContain('SUMMARY:Drive Rushville\\, IL to Port Byron\\, IL')
  expect(lines).toContain(`URL:${LINK}`)
  expect(lines.filter((line) => line.startsWith('TRIGGER'))).toEqual(['TRIGGER:-PT1H'])
  expect(lines.find((line) => line.startsWith('DESCRIPTION:Check'))).toContain('Take Route B.')
  expect(file.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true)
})

it('fills in Google Calendar, with the whole link in the notes', () => {
  const params = new URL(googleCalendarLink(plan, LINK)).searchParams
  expect(params.get('dates')).toBe('20270110T140000Z/20270110T160000Z')
  expect(params.get('details')).toContain(LINK)
})

it('offers no reminder for a trip that starts within the hour', () => {
  expect(canRemind(plan, Date.parse('2027-01-10T12:59:00Z'))).toBe(true)
  expect(canRemind(plan, Date.parse('2027-01-10T13:00:00Z'))).toBe(false)
})
