import { useId } from 'react'
import type { Place } from '../api/types'
import { clockAt, departurePresets } from '../lib/clock'
import { formatTimeOnly, zoneName } from '../lib/format'
import { Chips } from './Chips'
import { DateTimePicker } from './DateTimePicker'

interface Props {
  value: string // clock time at the origin
  onChange: (value: string) => void
  origin: Place | null
  timeZone: string
  now: Date
  error?: string
}

export function DepartureField({ value, onChange, origin, timeZone, now, error }: Props) {
  const id = useId()
  const nowThere = clockAt(now, timeZone)
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        Departure
      </label>
      <DateTimePicker id={id} label="Departure" value={value} onChange={onChange} nowThere={nowThere} invalid={Boolean(error)} />
      <div className="mt-2">
        <Chips
          label="Departure suggestions"
          options={departurePresets(now, timeZone).map(({ label, value }) => ({ label, value }))}
          selected={value}
          onPick={onChange}
        />
      </div>
      <p
        id={`${id}-help`}
        role={error ? 'alert' : undefined}
        className={`mt-2 text-[13px] leading-snug ${error ? 'font-medium text-red-700' : 'text-slate-600'}`}
      >
        {error ?? `${zoneName(timeZone)}. ${origin ? `It's ${formatTimeOnly(nowThere)} there now.` : 'It will follow your pickup city.'}`}
      </p>
    </div>
  )
}
