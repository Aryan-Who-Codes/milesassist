import { expect, it } from 'vitest'
import { lightAt, sunHeight } from './sun'

const DENVER = [39.74, -104.98] as const
const at = (time: string) => Date.parse(`2026-12-27T${time}:00-07:00`)

it('knows the sun over Denver at the end of December', () => {
  expect(sunHeight(at('12:01'), ...DENVER)).toBeCloseTo(26.9, 0) // its highest point that day
  // The almanac has sunrise at 7:20 AM and sunset at 4:42 PM.
  expect(lightAt(at('07:12'), ...DENVER)).toBe('twilight')
  expect(lightAt(at('07:28'), ...DENVER)).toBe('daylight')
  expect(lightAt(at('16:34'), ...DENVER)).toBe('daylight')
  expect(lightAt(at('16:50'), ...DENVER)).toBe('twilight')
  expect(lightAt(at('18:00'), ...DENVER)).toBe('dark')
})
