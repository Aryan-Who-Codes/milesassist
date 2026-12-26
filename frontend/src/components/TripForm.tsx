import { useEffect, useRef, useState } from 'react'
import type { ApiError } from '../api/client'
import { useNow } from '../hooks/useNow'
import { browserZone, nextFullHour } from '../lib/clock'
import { formatPounds } from '../lib/format'
import { overweightNote } from '../lib/notes'
import { DEFAULT_LOAD, EMPTY_WEIGHT_PRESETS, EXAMPLE_TRIP, LOAD_PRESETS } from '../lib/presets'
import { loadTruck, saveTruck } from '../lib/savedTruck'
import { parseWeight, type TripFormErrors, type TripFormValues, validateTrip } from '../lib/validate'
import { DepartureField } from './DepartureField'
import { Icon } from './Icon'
import { IntervalField } from './IntervalField'
import { LocateButton } from './LocateButton'
import { Message } from './Message'
import { PlaceInput } from './PlaceInput'
import { WeightField } from './WeightField'

const FIELD_OF_API_KEY: Record<string, keyof TripFormErrors> = {
  origin: 'origin',
  destination: 'destination',
  departure: 'departure',
  load_lb: 'load',
  empty_weight_lb: 'emptyWeight',
}

/** The server's messages that belong to one field. */
function serverErrors(error: ApiError | null): TripFormErrors {
  const errors: TripFormErrors = {}
  for (const [key, messages] of Object.entries(error?.details ?? {})) {
    const field = FIELD_OF_API_KEY[key]
    if (field && Array.isArray(messages)) errors[field] = String(messages[0])
  }
  return errors
}

interface Props {
  serverError: ApiError | null
  values?: TripFormValues | null // of a link, or of the plan on screen, which can come from a tip instead of from this form
  onSubmit: (values: TripFormValues) => void
  onClose?: () => void // set when there is a plan to go back to
}

// departure is null until the driver changes it, so the default can follow the origin's clock
type FormState = Omit<TripFormValues, 'departure'> & { departure: string | null }

export function TripForm({ serverError, values = null, onSubmit, onClose }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const now = useNow()
  const [state, setState] = useState<FormState>(() => ({
    origin: null,
    destination: null,
    departure: null,
    load: DEFAULT_LOAD,
    ...loadTruck(),
  }))
  const [truckOpen, setTruckOpen] = useState(false)
  const [checked, setChecked] = useState(false) // problems only show after the first try
  const [attempts, setAttempts] = useState(0)
  const [edited, setEdited] = useState(false) // since the last submit: old server messages no longer apply

  const timeZone = state.origin?.timezone ?? browserZone()
  const trip: TripFormValues = { ...state, departure: state.departure ?? nextFullHour(now, timeZone) }
  const problems = validateTrip(trip, timeZone, now)
  const emptyWeight = trip.emptyWeight.trim() ? parseWeight(trip.emptyWeight) : null
  const overweight = overweightNote(parseWeight(trip.load), emptyWeight)
  const errors: TripFormErrors = checked ? { ...(edited ? {} : serverErrors(serverError)), ...problems } : {}

  function update(changes: Partial<FormState>) {
    setState((s) => ({ ...s, ...changes }))
    setEdited(true)
  }

  /** A problem with a weight has to be seen. */
  const showTruckFor = (found: TripFormErrors) => (found.load || found.emptyWeight) && setTruckOpen(true)

  function submit() {
    setChecked(true)
    setAttempts((n) => n + 1)
    showTruckFor(problems)
    if (Object.keys(problems).length) return
    setEdited(false)
    saveTruck(trip)
    setTruckOpen(false)
    onSubmit(trip)
  }

  // The form shows the trip that is on screen, wherever that came from.
  const [seenValues, setSeenValues] = useState<TripFormValues | null>(null)
  if (values !== seenValues) {
    setSeenValues(values)
    if (values) {
      // a default departure keeps following the clock
      setState((s) => ({ ...values, departure: values.departure === trip.departure ? s.departure : values.departure }))
      const found = validateTrip(values, values.origin?.timezone ?? timeZone, now)
      if (Object.keys(found).length) {
        setChecked(true)
        showTruckFor(found)
      }
    }
  }

  // A message from the server can belong to a field that is folded away.
  const [seenError, setSeenError] = useState(serverError)
  if (serverError !== seenError) {
    setSeenError(serverError)
    const found = serverErrors(serverError)
    if (Object.keys(found).length) setChecked(true) // also for a trip from a link, where nobody pressed the button
    showTruckFor(found)
  }

  // After a failed attempt, or a "no" from the server, go to the first field that needs a change.
  useEffect(() => {
    if (!attempts && !serverError) return
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')
    field?.focus({ preventScroll: true })
    field?.scrollIntoView?.({ block: 'center' }) // in the middle, so the message below it is in view too
  }, [attempts, serverError])

  return (
    <form
      ref={formRef}
      noValidate
      aria-label="Trip details"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-3.5 short:space-y-2.5"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[1.75rem] short:text-2xl leading-[1.1] font-bold tracking-[-0.04em]">
          {onClose ? 'Change the trip' : 'Where are you hauling?'}
        </h2>
        {onClose && (
          <button type="button" onClick={onClose} className="min-h-8 text-sm font-medium text-blue-800 pointer-coarse:min-h-11">
            Close
          </button>
        )}
      </div>

      <div>
        <div className="place-box relative rounded-2xl bg-slate-100">
          <PlaceInput label="Origin" value={state.origin} onChange={(origin) => update({ origin })} error={errors.origin} />
          <div className="mr-4 ml-11 border-t border-slate-300" />
          <PlaceInput
            label="Destination"
            value={state.destination}
            onChange={(destination) => update({ destination })}
            error={errors.destination}
            end
          />
          {(state.origin || state.destination) && (
            <button
              type="button"
              aria-label="Swap origin and destination"
              title="Swap origin and destination"
              onClick={() => update({ origin: state.destination, destination: state.origin })}
              className="absolute top-[38px] short:top-[30px] right-3 grid h-9 w-9 place-items-center rounded-full bg-white shadow-[0_1px_5px_rgb(0_0_0/0.16)] hover:bg-slate-200 pointer-coarse:top-[34px] pointer-coarse:h-11 pointer-coarse:w-11"
            >
              <Icon name="swap" className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 px-1">
          <LocateButton onFound={(origin) => update({ origin })} />
          {!onClose && (
            <button
              type="button"
              onClick={() => update(EXAMPLE_TRIP)}
              className="min-h-8 text-[13px] font-medium text-blue-800 pointer-coarse:min-h-11"
            >
              Use an example trip
            </button>
          )}
        </div>
      </div>

      <DepartureField
        value={trip.departure}
        onChange={(departure) => update({ departure })}
        origin={state.origin}
        timeZone={timeZone}
        now={now}
        error={errors.departure}
      />

      <div className="fold rounded-2xl bg-slate-100">
        <button
          type="button"
          aria-expanded={truckOpen}
          onClick={() => setTruckOpen(!truckOpen)}
          className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
        >
          <Icon name="van" className="h-5 w-5" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-tight font-semibold">
              Truck: {problems.load ? 'enter your load' : `${formatPounds(parseWeight(trip.load))} load`}
            </span>
            <span className="mt-0.5 block text-[13px] leading-tight text-slate-600">
              Set your own load, wind risk depends on it. Weather every {state.interval} miles.
            </span>
          </span>
          <Icon name="down" className={`h-5 w-5 fold-arrow text-slate-600 transition ${truckOpen ? 'rotate-180' : ''}`} />
        </button>
        {/* stays mounted, so nothing typed is lost */}
        <div hidden={!truckOpen} className="space-y-2 px-2 pb-2">
          <WeightField
            label="Load weight"
            value={state.load}
            onChange={(load) => update({ load })}
            presets={LOAD_PRESETS}
            error={errors.load}
            help="Cargo only. Wind rules get stricter over 30,000 and 40,000 lb."
          />
          <WeightField
            label="Empty truck weight"
            optional
            value={state.emptyWeight}
            onChange={(emptyWeight) => update({ emptyWeight })}
            presets={EMPTY_WEIGHT_PRESETS}
            error={errors.emptyWeight}
            help="Truck and trailer without cargo. With it, routes avoid roads with weight limits."
          />
          <IntervalField value={state.interval} onChange={(interval) => update({ interval })} />
        </div>
      </div>
      <div aria-live="polite" className="empty:hidden">
        {overweight && (
          <Message tone="warning" title="The truck is over the normal weight limit">
            {overweight}
          </Message>
        )}
      </div>

      {/* On large screens the button stays in view while the form scrolls. */}
      <div className="form-action bg-white lg:sticky lg:bottom-0 lg:z-10 lg:-mb-2 lg:py-2 short:py-1.5">
        <button
          type="submit"
          className="min-h-13 short:min-h-11 w-full rounded-2xl bg-sign-go px-4 text-[17px] font-semibold text-on-sign hover:bg-ink-soft active:scale-[0.99]"
        >
          See routes
        </button>
      </div>
    </form>
  )
}
