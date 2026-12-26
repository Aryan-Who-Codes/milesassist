import type { Plan, RiskKey } from '../api/types'

// Neighbouring colours stay distinguishable for colour-blind drivers. Yellow and orange are still pale
// on a white map, so the letter or the label is always shown with them.
export interface RiskMeta {
  level: number
  key: RiskKey
  label: string
  glyph: string // the letter in map markers and chips
  color: string // chips, markers and bars
  heat: string // heatmap cells: Low is pale, so calm weather stays in the background
  ink: string // readable text on `color`
  dark: string // instead of `heat` on the dark page, and instead of `color` for No Travel
}

/** The index is the level. */
export const RISK_LEVELS: RiskMeta[] = [
  { level: 0, key: 'low', label: 'Low', glyph: 'L', color: '#24854a', heat: '#cdebd5', ink: '#ffffff', dark: '#24854a' },
  { level: 1, key: 'moderate', label: 'Moderate', glyph: 'M', color: '#f5c93a', heat: '#f5c93a', ink: '#191919', dark: '#f5c93a' },
  { level: 2, key: 'high', label: 'High', glyph: 'H', color: '#ee7d2d', heat: '#ee7d2d', ink: '#191919', dark: '#ee7d2d' },
  { level: 3, key: 'severe', label: 'Severe', glyph: 'S', color: '#c62d32', heat: '#c62d32', ink: '#ffffff', dark: '#c62d32' },
  { level: 4, key: 'no_travel', label: 'No Travel', glyph: 'X', color: '#4a1259', heat: '#4a1259', ink: '#ffffff', dark: '#9a4cc4' },
]

/** The dark purple of No Travel would sink into a dark page, and it is the last thing that may be missed. */
export const riskColor = (risk: RiskMeta) => (risk.key === 'no_travel' ? `light-dark(${risk.color}, ${risk.dark})` : risk.color)
/** For the heatmap and what explains it, where Low is pale by day and green at night. */
export const riskHeat = (risk: RiskMeta) => `light-dark(${risk.heat}, ${risk.dark})`

export const RISK_BY_KEY = Object.fromEntries(RISK_LEVELS.map((r) => [r.key, r])) as Record<RiskKey, RiskMeta>

/** How high a bar for a level is, in percent, from Low to No Travel. */
export const BAR_HEIGHTS = [18, 45, 65, 82, 100]

export const CAUSES: Record<string, string> = { w: 'wind', r: 'rain', s: 'snow' }

// By rank, so the recommended route always has the same colour: navy, then sky blue, then plum. They are calm next to the green of
// the page and none of them looks like a risk. On the dark page each one is a lighter shade of itself, because navy would sink into
// the dark map. People who see fewer colours can tell them apart by their brightness, and everybody by the letters.
const RANK_COLORS = [
  { light: '#23407c', dark: '#c2d0ff' },
  { light: '#1f7bbd', dark: '#3aa0d6' },
  { light: '#a0567e', dark: '#d488ae' },
]

/** Both shades, for the map, which can't read CSS. */
export const routeShades = ({ routes }: Pick<Plan, 'routes'>, id: string) =>
  RANK_COLORS[routes.findIndex((route) => route.id === id)] ?? { light: '#475569', dark: '#a8b7c5' }

/** The CSS colour that follows the theme of the page. */
export function routeColor(plan: Pick<Plan, 'routes'>, id: string): string {
  const { light, dark } = routeShades(plan, id)
  return `light-dark(${light}, ${dark})`
}
