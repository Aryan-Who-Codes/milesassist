import type { IconName } from '../lib/icons'
import { Icon } from './Icon'

interface Props<T> {
  label: string
  options: { label: string; hint?: string; icon: IconName; value: T }[]
  selected: T
  onPick: (value: T) => void
}

/** Quick choices under an input. The driver can still type something else. */
export function Chips<T extends string | number>({ label, options, selected, onPick }: Props<T>) {
  return (
    <div className={`grid gap-2 ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          onClick={() => onPick(option.value)}
          aria-pressed={selected === option.value}
          className={`min-h-9 rounded-md px-1 pt-1.5 pb-1 text-sm leading-tight font-medium pointer-coarse:min-h-11 ${
            selected === option.value ? 'bg-ink text-white' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
          }`}
        >
          <Icon name={option.icon} className="mx-auto mb-1 h-7 w-7" />
          {option.label} {option.hint && <span className="block font-bold tabular-nums">{option.hint}</span>}
        </button>
      ))}
    </div>
  )
}
