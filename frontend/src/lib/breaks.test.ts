import { expect, it } from 'vitest'
import { makeRoute } from '../test/plan'
import { requiredBreaks } from './breaks'

const after = (hours: number) => requiredBreaks(makeRoute('A', { duration_seconds: hours * 3600, arrival_utc: '2027-01-11T00:00:00Z' }))

it('needs no break up to 8 hours', () => {
  expect(after(8)).toBeNull()
})

it('adds half an hour after 8 hours and a rest after 11', () => {
  expect(after(8.1)).toEqual({ short: 1, rests: 0, arrival: '2027-01-11T00:30:00.000Z' })
  expect(after(11)).toMatchObject({ short: 1, rests: 0 })
  expect(after(12)).toEqual({ short: 1, rests: 1, arrival: '2027-01-11T10:30:00.000Z' })
  expect(after(20)).toMatchObject({ short: 2, rests: 1 }) // 11 hours, then 9
  expect(after(22)).toMatchObject({ short: 2, rests: 1 })
  expect(after(23)).toMatchObject({ short: 2, rests: 2 })
})
