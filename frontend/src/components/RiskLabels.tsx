import type { RiskKey } from '../api/types'
import { RISK_BY_KEY, riskColor, riskHeat, type RiskMeta } from '../lib/risk'

/** `heat` gives the colours of the squares on the map. */
export function RiskSwatch({ risk, heat }: { risk: RiskMeta; heat?: boolean }) {
  const paleByDay = heat && risk.key === 'low'
  return (
    <span
      className="risk-dot grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] leading-none font-bold"
      style={{ background: heat ? riskHeat(risk) : riskColor(risk), color: paleByDay ? `light-dark(#191919, ${risk.ink})` : risk.ink }}
      aria-hidden="true"
    >
      {risk.glyph}
    </span>
  )
}

export function RiskChip({ risk }: { risk: RiskKey }) {
  const { label } = RISK_BY_KEY[risk]
  return (
    <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
      <RiskSwatch risk={RISK_BY_KEY[risk]} />
      {label}
    </span>
  )
}
