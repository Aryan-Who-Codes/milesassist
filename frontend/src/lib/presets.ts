import type { Place } from '../api/types'
import type { IconName } from './icons'

export interface Preset {
  label: string
  value: number
  icon: IconName // for drivers who don't read English
}

// Typical, rounded values. The driver can type any number.
export const LOAD_PRESETS: Preset[] = [
  { label: 'No cargo', value: 0, icon: 'cargo0' },
  { label: 'Light', value: 25_000, icon: 'cargo1' },
  { label: 'Heavy', value: 42_000, icon: 'cargo2' },
  { label: 'Near max', value: 48_000, icon: 'cargo3' },
]

/** Tractor and trailer, without cargo. */
export const EMPTY_WEIGHT_PRESETS: Preset[] = [
  { label: 'Tractor only', value: 18_000, icon: 'tractor' },
  { label: 'Flatbed', value: 29_000, icon: 'flatbed' },
  { label: 'Dry van', value: 32_000, icon: 'van' },
  { label: 'Reefer', value: 35_000, icon: 'reefer' },
]

// What most drivers have, so the form starts almost filled in. The load is a heavy one on purpose: if a driver
// forgets to change it, the wind is rated too strictly and never too loosely.
export const DEFAULT_LOAD = '42,000'
export const DEFAULT_EMPTY_WEIGHT = '32,000'

// Three different roads across the Rockies: I-80 (wind), I-70 (snow) and US-40.
export const EXAMPLE_TRIP: { origin: Place; destination: Place; load: string; emptyWeight: string } = {
  origin: { title: 'Denver, CO', lat: 39.738453, lon: -104.984853, timezone: 'America/Denver' },
  destination: { title: 'Salt Lake City, UT', lat: 40.758478, lon: -111.888142, timezone: 'America/Denver' },
  load: DEFAULT_LOAD,
  emptyWeight: DEFAULT_EMPTY_WEIGHT,
}
