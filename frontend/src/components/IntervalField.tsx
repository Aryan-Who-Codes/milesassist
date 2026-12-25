import type { Interval } from '../api/types'
import type { IconName } from '../lib/icons'
import { Icon } from './Icon'

const CHOICES: { value: Interval; hint: string; icon: IconName }[] = [
  { value: 10, hint: 'most detail', icon: 'every10' },
  { value: 25, hint: 'balanced', icon: 'every25' },
  { value: 50, hint: 'quickest', icon: 'every50' },
]

export function IntervalField({ value, onChange }: { value: Interval; onChange: (value: Interval) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[15px] font-semibold text-ink">Check the weather every</legend>
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
        {CHOICES.map((choice) => (
          <label
            key={choice.value}
            className={`cursor-pointer rounded-md px-3 py-2 leading-tight text-center text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sign-go ${
              value === choice.value ? 'bg-ink text-white' : 'text-slate-800 hover:bg-slate-200'
            }`}
          >
            <input
              type="radio"
              name="interval"
              className="sr-only"
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <Icon name={choice.icon} className="mx-auto h-6 w-6" />
            <span className="text-[15px] font-bold">{choice.value} miles</span>
            <span className="block text-xs">{choice.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
