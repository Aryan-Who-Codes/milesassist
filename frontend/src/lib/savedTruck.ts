import type { Interval } from '../api/types'
import { DEFAULT_EMPTY_WEIGHT } from './presets'
import type { TripFormValues } from './validate'

// Kept in this browser only. The load is left out on purpose: last week's load could hide a wind rule.
type SavedTruck = Pick<TripFormValues, 'emptyWeight' | 'interval'>

const KEY = 'truck'
const DEFAULTS: SavedTruck = { emptyWeight: DEFAULT_EMPTY_WEIGHT, interval: 25 }
export const INTERVALS: Interval[] = [10, 25, 50]

export function loadTruck(): SavedTruck {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return {
      emptyWeight: typeof saved.emptyWeight === 'string' ? saved.emptyWeight : DEFAULTS.emptyWeight,
      interval: INTERVALS.includes(saved.interval) ? saved.interval : DEFAULTS.interval,
    }
  } catch {
    return DEFAULTS // storage is blocked or holds something else
  }
}

export function saveTruck({ emptyWeight, interval }: SavedTruck): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ emptyWeight, interval }))
  } catch {
    // private mode: nothing is remembered
  }
}
