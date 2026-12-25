import type { RiskKey } from '../api/types'
import { RISK_BY_KEY, type RiskMeta } from '../lib/risk'

export function RiskSwatch({ risk, color = risk.color }: { risk: RiskMeta; color?: string }) {
  return (
    <span
      className="risk-dot grid h-5 w-5 shrink-0 place-items-center rounded-full pt-0.5 text-[11px] leading-none font-extrabold"
      style={{ background: color, color: color === risk.color ? risk.ink : '#191919' }} // the heatmap's Low is pale
      aria-hidden="true"
    >
      {risk.glyph}
    </span>
  )
}

export function RiskChip({ risk }: { risk: RiskKey }) {
  const { color, ink, glyph, label } = RISK_BY_KEY[risk]
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded px-1.5 pt-1 pb-0.5 text-xs leading-none font-bold whitespace-nowrap ring-1 ring-black/20"
      style={{ background: color, color: ink }}
    >
      <span aria-hidden="true">{glyph}</span>
      {label}
    </span>
  )
}
