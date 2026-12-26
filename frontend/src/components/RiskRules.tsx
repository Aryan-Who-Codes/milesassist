import { formatPounds } from '../lib/format'
import { NO_TRAVEL_LOAD_LB, RAIN_IN_HR, SEVERE_LOAD_LB, SNOW_IN_HR, windLimits } from '../lib/limits'
import { RISK_LEVELS } from '../lib/risk'
import { RiskSwatch } from './RiskLabels'

function loadRule(loadLb: number): string {
  const load = formatPounds(loadLb)
  if (loadLb > SEVERE_LOAD_LB)
    return `${load} is over ${formatPounds(SEVERE_LOAD_LB)}, so wind is Severe from 35 mph and No Travel from 45. A light load gets that at 45 and 55.`
  if (loadLb > NO_TRAVEL_LOAD_LB)
    return `${load} is over ${formatPounds(NO_TRAVEL_LOAD_LB)}, so wind is No Travel from 45 mph. A lighter load gets that at 55.`
  return `The wind limits get stricter over ${formatPounds(NO_TRAVEL_LOAD_LB)} and again over ${formatPounds(SEVERE_LOAD_LB)}. ${load} is under both.`
}

/** The rules behind every colour, with the wind limits of this truck. */
export function RiskRules({ loadLb }: { loadLb: number }) {
  const wind = windLimits(loadLb)
  return (
    <details className="fold rounded-2xl bg-slate-100 text-[13px]">
      <summary className="px-4 py-3 text-sm font-semibold">How the weather is rated</summary>
      <div className="px-4 pb-4">
        <p className="mb-3 leading-snug text-slate-600">{loadRule(loadLb)}</p>
        <table className="w-full border-collapse text-left tabular-nums">
          <thead>
            <tr className="text-slate-600">
              <th scope="col" className="pb-1.5 font-normal">
                From
              </th>
              <th scope="col" className="pb-1.5 text-right font-normal">
                <span className="font-semibold text-ink">Wind</span> mph
              </th>
              <th scope="col" className="pb-1.5 text-right font-normal">
                <span className="font-semibold text-ink">Rain</span> in/hr
              </th>
              <th scope="col" className="pb-1.5 text-right font-normal">
                <span className="font-semibold text-ink">Snow</span> in/hr
              </th>
            </tr>
          </thead>
          <tbody>
            {RISK_LEVELS.slice(1).map((risk, i) => {
              const over = risk.key === 'no_travel' ? 'over ' : ''
              return (
                <tr key={risk.key} className="border-t border-slate-200">
                  <th scope="row" className="py-2 font-medium">
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <RiskSwatch risk={risk} /> {risk.label}
                    </span>
                  </th>
                  <td className="py-2 text-right">{wind[i] ?? <span className="text-slate-600">skipped</span>}</td>
                  <td className="py-2 text-right whitespace-nowrap">{over + RAIN_IN_HR[i].toFixed(2)}</td>
                  <td className="py-2 text-right whitespace-nowrap">{over + SNOW_IN_HR[i].toFixed(1)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs leading-snug text-slate-600">
          Below Moderate it is Low. Each checkpoint gets the worst of the three, for the hour the truck is there.
        </p>
      </div>
    </details>
  )
}
