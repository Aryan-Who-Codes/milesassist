import type { Route } from '../api/types'
import { RISK_BY_KEY } from '../lib/risk'
import { Icon } from './Icon'

/** The route as a road from start to end, with the colour of the risk where the truck meets it. A chosen road gets a truck. */
export function RouteRoad({ route, selected }: { route: Route; selected: boolean }) {
  return (
    <div className="relative" aria-hidden="true">
      <div className="relative flex h-4 overflow-hidden rounded-full bg-slate-200">
        {route.checkpoints.map((c, i) => (
          <span key={i} style={{ flexGrow: c.to_mile - c.from_mile, background: RISK_BY_KEY[c.risk].color }} />
        ))}
        <span className="absolute inset-x-3 top-1/2 -mt-px border-t-2 border-dashed border-on-sign/85" />
      </div>
      {selected && (
        <span className="road-truck skeleton-skip">
          <Icon name="van" className="h-4 w-4" />
        </span>
      )}
    </div>
  )
}
