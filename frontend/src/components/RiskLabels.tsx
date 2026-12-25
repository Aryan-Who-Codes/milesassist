import type { RiskKey } from '../api/types'
import { RISK_BY_KEY, type RiskMeta } from '../lib/risk'

export function RiskSwatch({ risk, color = risk.color }: { risk: RiskMeta; color?: string }) {
  return (
    <span
      className="risk-dot grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] leading-none font-bold"
      style={{ background: color, color: color === risk.color ? risk.ink : '#191919' }} // the heatmap's Low is pale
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
