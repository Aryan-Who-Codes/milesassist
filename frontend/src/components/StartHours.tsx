import type { Plan, Route } from '../api/types'
import { levelsByStart } from '../lib/betterDeparture'
import { formatTick } from '../lib/format'
import { BAR_HEIGHTS, RISK_LEVELS, riskHeat } from '../lib/risk'

/** One bar for every hour the driver could leave, with the worst weather that start would meet. */
export function StartHours({ plan, route, picked }: { plan: Plan; route: Route; picked?: number }) {
  const levels = levelsByStart(plan, route)
  if (!levels.length) return null
  const last = levels.length - 1
  const tick = (hour: number) => formatTick(plan.departure_utc, hour, plan.origin.timezone)
  return (
    <figure className="mt-3">
      <figcaption className="text-xs text-slate-600">Worst weather on {route.label} for each hour you could leave</figcaption>
      <div className="mt-1.5 flex h-9 items-end gap-px" aria-hidden="true">
        {levels.map((level, hour) => (
          <span
            key={hour}
            className="relative min-w-0 flex-1 rounded-[2px]"
            style={{ height: `${BAR_HEIGHTS[level]}%`, background: riskHeat(RISK_LEVELS[level]) }}
          >
            {hour === picked && <span className="absolute -top-2.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-ink" />}
          </span>
        ))}
      </div>
      <p className="mt-1 flex justify-between text-xs text-slate-600 tabular-nums" aria-hidden="true">
        <span>{tick(0)}</span>
        <span>{tick(last)}</span>
      </p>
    </figure>
  )
}
