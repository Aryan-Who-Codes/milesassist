import { expect, it } from 'vitest'
import { windLimits } from './limits'

it.each([
  [30_000, [25, 35, 45, 55]],
  [30_001, [25, 35, null, 45]],
  [40_000, [25, 35, null, 45]],
  [40_001, [25, null, 35, 45]],
])('knows the wind limits for %i lb', (load, limits) => {
  expect(windLimits(load)).toEqual(limits)
})
