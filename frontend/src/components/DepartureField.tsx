import { useId } from 'react'
import type { Place } from '../api/types'
import { clockAt, departurePresets } from '../lib/clock'
import { formatTimeOnly, zoneName } from '../lib/format'
import { Chips } from './Chips'
import { DateTimePicker } from './DateTimePicker'
import { Field } from './Field'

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
    <Field
      id={id}
      label="Departure"
      help={`${zoneName(timeZone)}. ${
        origin ? `It's ${formatTimeOnly(nowThere)} there now.` : "This follows the origin's time zone once you pick it."
      }`}
      error={error}
    >
      <div className="space-y-2.5">
        <DateTimePicker id={id} label="Departure" value={value} onChange={onChange} nowThere={nowThere} invalid={Boolean(error)} />
        <Chips label="Departure suggestions" options={departurePresets(now, timeZone)} selected={value} onPick={onChange} />
      </div>
    </Field>
  )
}
