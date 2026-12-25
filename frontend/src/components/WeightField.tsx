import { useId } from 'react'
import type { Preset } from '../lib/presets'
import { parseWeight } from '../lib/validate'
import { Chips } from './Chips'

interface Props {
  label: string
  optional?: boolean
  value: string
  onChange: (value: string) => void
  presets: Preset[]
  help: string
  error?: string
}

/** The weight itself is the big thing. The presets only fill it in, so they don't repeat the number. */
export function WeightField({ label, optional, value, onChange, presets, help, error }: Props) {
  const id = useId()
  return (
    <div className="rounded-xl bg-white p-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-ink">
          {label} {optional && <span className="font-normal text-slate-600">(optional)</span>}
        </label>
        <div className="relative w-31 shrink-0">
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            maxLength={14}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-help`}
            className={`h-10 w-full rounded-lg border bg-slate-100 pr-8 pl-2 text-right text-[17px] font-semibold tracking-[-0.02em] tabular-nums pointer-coarse:h-11 ${error ? 'border-red-600' : 'border-transparent'}`}
          />
          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-slate-600">lb</span>
        </div>
      </div>
      <div className="mt-2.5">
        <Chips
          label={`${label} suggestions`}
          options={presets.map((p) => ({
            label: p.label,
            icon: p.icon,
            hint: p.value.toLocaleString('en-US'),
            value: p.value,
          }))}
          selected={parseWeight(value)}
          onPick={(pounds) => onChange(pounds.toLocaleString('en-US'))}
        />
      </div>
      <p
        id={`${id}-help`}
        role={error ? 'alert' : undefined}
        className={`mt-2 text-xs leading-snug ${error ? 'font-medium text-red-700' : 'text-slate-600'}`}
      >
        {error ?? help}
      </p>
    </div>
  )
}
