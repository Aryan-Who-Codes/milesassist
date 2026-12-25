import { expect, it } from 'vitest'
import { EXAMPLE_TRIP } from './presets'
import { MY_LOCATION, readTripHash, tripHash } from './tripLink'

const trip = { ...EXAMPLE_TRIP, departure: '2026-12-26T08:00', interval: 25 as const }
const hash = tripHash(trip)!

it('writes a trip into a link and reads it again', () => {
  expect(hash).toMatch(/^#from=Denver,\+CO@39.738453,-104.984853@America\/Denver&to=Salt\+Lake\+City,\+UT@/)
  expect(readTripHash(hash)).toEqual(trip)
  expect(readTripHash(tripHash({ ...trip, emptyWeight: '' })!)?.emptyWeight).toBe('')
})

it("never puts the driver's own position in a link", () => {
  expect(tripHash({ ...trip, origin: { ...trip.origin, title: MY_LOCATION } })).toBeNull()
})

it('refuses a link with anything wrong in it', () => {
  const broken = [
    ['', ''],
    ['39.738453', '99'],
    ['America/Denver', 'Mars/Base'],
    ['Denver,+CO', '%00'],
    ['T08:00', 'T99:00'],
    ['load=42000', 'load=42.000'],
    ['every=25', 'every=1'],
    ['&to=', '&nowhere='],
  ]
  expect(readTripHash('')).toBeNull()
  for (const [from, to] of broken.slice(1)) {
    expect(hash).toContain(from)
    expect(readTripHash(hash.replace(from, to)), to).toBeNull()
  }
})
