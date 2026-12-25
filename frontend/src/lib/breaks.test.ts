import { expect, it } from 'vitest'
import { makeCheckpoint, makeRoute } from '../test/plan'
import { requiredBreaks } from './breaks'

/** 60 mph without stops. */
const after = (hours: number) => {
  const at = (hour: number) => new Date(Date.parse('2027-01-10T00:00:00Z') + hour * 3_600_000).toISOString()
  return requiredBreaks(
    makeRoute('A', {
      duration_seconds: hours * 3600,
      distance_miles: hours * 60,
      arrival_utc: at(hours),
      checkpoints: [makeCheckpoint({ eta_utc: at(0) }), makeCheckpoint({ mile: hours * 60, eta_utc: at(hours) })],
    }),
  )
}

it('needs no break up to 8 hours', () => {
  expect(after(8)).toBeNull()
})

it('adds half an hour after 8 hours and a rest after 11, and says where', () => {
  expect(after(9)).toEqual({ stops: [{ kind: 'break', mile: 480 }], rests: 0, arrival: '2027-01-10T09:30:00.000Z' })
  expect(after(11)?.rests).toBe(0)
  expect(after(12)).toEqual({
    stops: [
      { kind: 'break', mile: 480 },
      { kind: 'rest', mile: 660 },
    ],
    rests: 1,
    arrival: '2027-01-10T22:30:00.000Z',
  })
  // 11 hours, then 9
  expect(after(20)?.stops.map((stop) => Math.round(stop.mile))).toEqual([480, 660, 1140])
  expect(after(23)?.rests).toBe(2)
})
