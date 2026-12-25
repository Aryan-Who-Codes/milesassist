import type { Interval } from '../api/types'

const CHOICES: { value: Interval; hint: string }[] = [
  { value: 10, hint: 'Most detail, takes the longest.' },
  { value: 25, hint: 'A good balance of detail and speed.' },
  { value: 50, hint: 'Quickest, with less detail.' },
]

export function IntervalField({ value, onChange }: { value: Interval; onChange: (value: Interval) => void }) {
  return (
    <fieldset className="rounded-xl bg-white p-3">
      <legend className="float-left mb-2.5 text-sm font-semibold text-ink">Check the weather every</legend>
      <div className="clear-both grid grid-cols-3 rounded-full bg-slate-100 p-1">
        {CHOICES.map((choice) => (
          <label
            key={choice.value}
            className={`flex h-8 cursor-pointer items-center justify-center rounded-full text-[13px] font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sign-go pointer-coarse:h-10 ${
              value === choice.value ? 'bg-ink text-white' : 'text-slate-800 hover:text-ink'
            }`}
          >
            <input
              type="radio"
              name="interval"
              className="sr-only"
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            {choice.value} miles
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs leading-snug text-slate-600">{CHOICES.find((choice) => choice.value === value)?.hint}</p>
    </fieldset>
  )
}
