import type { IconName } from '../lib/icons'
import { Icon } from './Icon'

interface Props<T> {
  label: string
  options: { label: string; hint?: string; icon?: IconName; value: T }[] // the hint is only read out and shown on hover
  selected: T
  onPick: (value: T) => void
}

/** Quick choices for a field. The driver can still type something else. */
export function Chips<T extends string | number>({ label, options, selected, onPick }: Props<T>) {
  return (
    <div
      className={`grid gap-1.5 ${options.length === 3 ? 'grid-cols-[repeat(3,auto)]' : 'grid-cols-[repeat(4,auto)]'}`}
      role="group"
      aria-label={label}
    >
      {options.map(({ label, hint, icon, value }) => (
        <button
          key={label}
          type="button"
          onClick={() => onPick(value)}
          aria-pressed={selected === value}
          aria-label={hint && `${label} ${hint}`}
          title={hint && `${hint} lb`}
          className={`px-1 text-xs leading-tight font-medium tracking-[-0.015em] whitespace-nowrap transition-colors ${
            icon ? 'rounded-xl py-2' : 'min-h-8 rounded-full pointer-coarse:min-h-10'
          } ${selected === value ? 'bg-ink text-white' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'}`}
        >
          {icon && <Icon name={icon} className="mx-auto mb-1 h-6 w-6" />}
          {label}
        </button>
      ))}
    </div>
  )
}
