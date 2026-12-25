import type { IconName } from './icons'

export type MapMode = 'map' | 'satellite' | 'dark'

export const MAP_MODES: { value: MapMode; label: string; icon: IconName }[] = [
  { value: 'map', label: 'Map', icon: 'map' },
  { value: 'satellite', label: 'Satellite', icon: 'satellite' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
]

const KEY = 'map-mode'

export function loadMapMode(): MapMode {
  try {
    const saved = localStorage.getItem(KEY)
    return MAP_MODES.find(({ value }) => value === saved)?.value ?? 'map'
  } catch {
    return 'map' // storage is blocked
  }
}

/** Remembers the map style. With the dark map the whole page is dark, or the panel next to it would still dazzle at night. */
export function applyMapMode(mode: MapMode): void {
  if (mode === 'dark') document.documentElement.dataset.theme = 'dark'
  else delete document.documentElement.dataset.theme
  try {
    localStorage.setItem(KEY, mode) // public/theme.js reads it at the next visit
  } catch {
    // private mode: nothing is remembered
  }
}
