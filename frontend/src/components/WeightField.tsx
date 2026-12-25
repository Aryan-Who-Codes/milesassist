import { useId } from 'react'
import type { Preset } from '../lib/presets'
import { parseWeight } from '../lib/validate'
import { Chips } from './Chips'
import { Field, inputClass } from './Field'

interface Props {
  label: string
  optional?: boolean
  value: string
  onChange: (value: string) => void
  presets: Preset[]
  help: string
  error?: string
}

export function WeightField({ label, optional, value, onChange, presets, help, error }: Props) {
  const id = useId()
  return (
    <Field
      id={id}
      label={
        <>
          {label} {optional && <span className="font-normal text-slate-600">(optional)</span>}
        </>
      }
      help={help}
      error={error}
    >
      <div className="space-y-2.5">
        <div className="relative">
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            maxLength={14}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-help`}
            className={`w-full pr-12 pl-3.5 ${inputClass(Boolean(error))}`}
          />
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 pt-0.5 text-slate-600">lb</span>
        </div>
        <Chips
          label={`${label} suggestions`}
          options={presets.map((p) => ({ label: p.label, icon: p.icon, hint: p.value.toLocaleString('en-US'), value: p.value }))}
          selected={parseWeight(value)}
          onPick={(pounds) => onChange(pounds.toLocaleString('en-US'))}
        />
      </div>
    </Field>
  )
}
