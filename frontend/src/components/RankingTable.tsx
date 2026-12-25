import type { Plan, Route } from '../api/types'

interface Row {
  name: string
  value: (route: Route) => number
  text: (route: Route) => string
}

const LEVEL_POINTS = { low: 0, moderate: 1, high: 2, severe: 3, no_travel: 4 }

/** From the miles, because the average in the answer is rounded and could hide what decided. */
function averageRisk({ miles_by_risk: miles }: Route): number {
  const keys = Object.keys(LEVEL_POINTS) as (keyof typeof LEVEL_POINTS)[]
  const total = keys.reduce((sum, key) => sum + miles[key], 0)
  return keys.reduce((sum, key) => sum + miles[key] * LEVEL_POINTS[key], 0) / (total || 1)
}

const milesAt = (name: string, key: 'no_travel' | 'severe' | 'high'): Row => ({
  name,
  value: (route) => route.miles_by_risk[key],
  text: (route) => String(Number(route.miles_by_risk[key].toFixed(1))),
})

/** The steps of the ranking from top to bottom, and the one that put the first route before the second. */
export function RankingTable({ routes }: Pick<Plan, 'routes'>) {
  const [first, second] = routes
  if (!second) return null
  const apart = Math.abs(averageRisk(first) - averageRisk(second))
  const digits = apart > 1e-9 && apart < 0.01 ? 3 : 2
  const rows: Row[] = [
    milesAt('No Travel miles', 'no_travel'),
    milesAt('Severe miles', 'severe'),
    milesAt('High miles', 'high'),
    { name: 'Average risk', value: averageRisk, text: (route) => averageRisk(route).toFixed(digits) },
    { name: 'Drive', value: (route) => route.duration_seconds, text: (route) => route.duration_label },
  ]
  const decided = rows.findIndex(({ value }) => Math.abs(value(first) - value(second)) > 1e-9)
  return (
    <table className="w-full border-collapse text-left tabular-nums">
      <thead>
        <tr>
          <th className="sr-only">Step</th>
          {routes.map((route) => (
            <th key={route.id} scope="col" className="pb-1.5 text-right font-semibold text-ink">
              {route.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, text }, i) => (
          <tr key={name} className={`border-t border-slate-200 ${i === decided ? 'font-semibold text-ink' : 'text-slate-600'}`}>
            <th scope="row" className={`py-2 pr-2 ${i === decided ? 'font-semibold' : 'font-normal'}`}>
              {name}
              {i === decided && (
                <span className="block text-xs font-normal text-slate-600">
                  put {first.id} before {second.id}
                </span>
              )}
            </th>
            {routes.map((route) => (
              <td key={route.id} className="py-2 pl-2 text-right whitespace-nowrap">
                {text(route)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
