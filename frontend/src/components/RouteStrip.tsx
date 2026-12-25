import { type MouseEvent, useState } from 'react'
import type { Checkpoint, Plan, Route } from '../api/types'
import { formatClock, formatMiles } from '../lib/format'
import { RISK_BY_KEY } from '../lib/risk'
import { Icon } from './Icon'

const MODERATE_WIND_MPH = 25 // drawn as a line, so a calm route also looks calm
const MODERATE_IN_HR = { Rain: 0.1, Snow: 0.5 }
const SCALE_MPH = 40 // the least the chart shows; stronger wind makes it taller

interface LaneProps {
  checkpoints: Checkpoint[]
  name: 'Rain' | 'Snow'
  value: (c: Checkpoint) => number
}

/** One thin row for rain or snow, darker where there is more of it. */
function Lane({ checkpoints, name, value }: LaneProps) {
  const most = Math.max(...checkpoints.map(value))
  if (!most) return null
  return (
    <div className="mt-2 text-sm text-slate-700">
      <div className="flex h-2.5 overflow-hidden rounded-sm bg-slate-100">
        {checkpoints.map((c, i) => (
          <span
            key={i}
            className="bg-blue-800"
            style={{ flexGrow: c.to_mile - c.from_mile, opacity: value(c) && 0.25 + 0.75 * (value(c) / most) }}
          />
        ))}
      </div>
      <span className="mt-1 flex items-center gap-1.5">
        <Icon name={name === 'Rain' ? 'rain' : 'snow'} className="-mt-0.5 h-4 w-4" />
        {name}, up to {most} in/hr. Moderate starts at {MODERATE_IN_HR[name]}.
      </span>
    </div>
  )
}

interface Props {
  plan: Plan
  route: Route
  selected: number | null // position in route.checkpoints
  onSelect: (index: number) => void
}

/**
 * The trip from left to right: the wind at each mile when the truck gets there, in the colour of the risk.
 * The table below says the same in words, so this is one picture for screen readers and not 100 buttons.
 */
export function RouteStrip({ plan, route, selected, onSelect }: Props) {
  const [hovered, setHovered] = useState<number | null>(null)
  const { checkpoints } = route
  const total = checkpoints[checkpoints.length - 1].to_mile
  const strongest = checkpoints.reduce((best, c, i) => (c.wind_mph > checkpoints[best].wind_mph ? i : best), 0)
  const scale = Math.max(SCALE_MPH, checkpoints[strongest].wind_mph)
  const active = hovered ?? selected
  const shown = checkpoints[active ?? strongest]
  // These bars have the colour of a risk although the wind is calm, which needs a word.
  const notWind = checkpoints.filter((c) => c.risk !== 'low' && c.wind_mph < MODERATE_WIND_MPH)
  const otherCauses = ['Rain', 'Snow']
    .filter((name) => notWind.some((c) => c.reason.startsWith(name)))
    .join(' and ')
    .toLowerCase()
  const dry = checkpoints.every((c) => !c.rain_in_hr && !c.snow_in_hr)

  function indexAt(e: MouseEvent<HTMLElement>): number {
    const box = e.currentTarget.getBoundingClientRect()
    const mile = ((e.clientX - box.left) / box.width) * total
    const index = checkpoints.findIndex((c) => mile <= c.to_mile)
    return index === -1 ? checkpoints.length - 1 : index
  }

  return (
    <section aria-label={`Weather along ${route.label}`}>
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Icon name="wind" className="-mt-0.5 h-5 w-5" /> Wind along {route.label}
      </h2>
      <p className="text-sm text-slate-700" aria-hidden="true">
        {active === null ? 'Strongest: ' : `${formatClock(shown.eta_utc, plan.origin.timezone)}: `}
        <strong>{shown.wind_mph} mph</strong> at mile {Math.round(shown.mile).toLocaleString('en-US')}
      </p>
      <div
        role="img"
        aria-label={`The strongest wind is ${checkpoints[strongest].wind_mph} mph near mile ${Math.round(checkpoints[strongest].mile)}.`}
        className="relative mt-3 h-24 border-b border-slate-400"
      >
        {/* a shortcut for the mouse: the table has a button for every checkpoint */}
        <div
          role="presentation"
          className="flex h-full cursor-pointer items-end"
          onMouseMove={(e) => setHovered(indexAt(e))}
          onMouseLeave={() => setHovered(null)}
          onClick={(e) => onSelect(indexAt(e))}
        >
          {checkpoints.map((c, i) => (
            <span
              key={i}
              className={checkpoints.length > 60 ? '' : 'border-r-2 border-white last:border-r-0'}
              style={{
                flexGrow: c.to_mile - c.from_mile,
                height: `${Math.max(4, (c.wind_mph / scale) * 100)}%`,
                background: RISK_BY_KEY[c.risk].color,
                opacity: active === null || active === i ? 1 : 0.45,
              }}
            />
          ))}
        </div>
        <span
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink"
          style={{ bottom: `${(MODERATE_WIND_MPH / scale) * 100}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-600" aria-hidden="true">
        <span>Start</span>
        <span>{formatMiles(total / 2)}</span>
        <span>{formatMiles(total)}</span>
      </div>
      <Lane checkpoints={checkpoints} name="Rain" value={(c) => c.rain_in_hr} />
      <Lane checkpoints={checkpoints} name="Snow" value={(c) => c.snow_in_hr} />
      <p className="mt-1.5 text-sm text-slate-700">
        For wind, Moderate starts at the dashed line, {MODERATE_WIND_MPH} mph.{dry && ' No rain or snow at any checkpoint.'}
        {otherCauses && ` Bars below it that are not green are risky because of ${otherCauses}, not wind.`}
      </p>
    </section>
  )
}
