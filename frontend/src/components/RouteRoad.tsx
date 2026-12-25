import type { Route } from '../api/types'
import { RISK_BY_KEY, riskColor } from '../lib/risk'

/** The route as a road from start to end, with the colour of the risk where the truck meets it. */
export function RouteRoad({ route }: { route: Route }) {
  return (
    <span aria-hidden="true" className="flex h-1.5 overflow-hidden rounded-full bg-slate-200">
      {route.checkpoints.map((c, i) => (
        <span key={i} style={{ flexGrow: c.to_mile - c.from_mile, background: riskColor(RISK_BY_KEY[c.risk]) }} />
      ))}
    </span>
  )
}
