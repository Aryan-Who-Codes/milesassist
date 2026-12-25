import { useEffect, useRef, useState } from 'react'
import type { ApiError } from '../api/client'
import { useNow } from '../hooks/useNow'
import { browserZone, nextFullHour } from '../lib/clock'
import { formatPounds, formatTyped } from '../lib/format'
import { overweightNote } from '../lib/notes'
import { DEFAULT_LOAD, EMPTY_WEIGHT_PRESETS, EXAMPLE_TRIP, LOAD_PRESETS } from '../lib/presets'
import { loadTruck, saveTruck } from '../lib/savedTruck'
import { parseWeight, type TripFormErrors, type TripFormValues, validateTrip } from '../lib/validate'
import { DepartureField } from './DepartureField'
import { Icon } from './Icon'
import { IntervalField } from './IntervalField'
import { LocateButton } from './LocateButton'
import { Note } from './Notices'
import { PlaceInput } from './PlaceInput'
import { Steps } from './Steps'
import { WeightField } from './WeightField'

// The form in two short parts. Both stay mounted, so nothing typed is lost.
type Step = 1 | 2
const FIRST_STEP: (keyof TripFormErrors)[] = ['origin', 'destination', 'departure']
const stepOf = (errors: TripFormErrors): Step => (FIRST_STEP.some((field) => errors[field]) ? 1 : 2)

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
  const [step, setStep] = useState<Step>(1)
  const [sawTruck, setSawTruck] = useState(false)
  const [checked, setChecked] = useState<0 | Step>(0) // problems only show in the parts that were sent on
  const [attempts, setAttempts] = useState(0)
  const [edited, setEdited] = useState(false) // since the last submit: old server messages no longer apply

  const timeZone = state.origin?.timezone ?? browserZone()
  const trip: TripFormValues = { ...state, departure: state.departure ?? nextFullHour(now, timeZone) }
  const problems = validateTrip(trip, timeZone, now)
  const emptyWeight = trip.emptyWeight.trim() ? parseWeight(trip.emptyWeight) : null
  const overweight = overweightNote(parseWeight(trip.load), emptyWeight)
  const errors: TripFormErrors = checked ? { ...(edited ? {} : serverErrors(serverError)), ...problems } : {}
  if (checked < 2) errors.load = errors.emptyWeight = undefined
  const firstStepIsFine = !FIRST_STEP.some((field) => problems[field])
  // The weights start with typical values, so everybody passes them once. After that there is no need to.
  const isLast = step === 2 || sawTruck

  function update(changes: Partial<FormState>) {
    setState((s) => ({ ...s, ...changes }))
    setEdited(true)
  }

  function openStep(next: Step) {
    setStep(next)
    if (next === 2) setSawTruck(true)
  }

  function fillExample() {
    update(EXAMPLE_TRIP)
    setSawTruck(true)
  }

  function submit() {
    if (!isLast) {
      setChecked((c) => (c === 2 ? 2 : 1))
      if (firstStepIsFine) openStep(2)
      else setAttempts((n) => n + 1)
      return
    }
    setChecked(2)
    setAttempts((n) => n + 1)
    if (Object.keys(problems).length) {
      setStep(stepOf(problems))
      return
    }
    setEdited(false)
    saveTruck(trip)
    onSubmit(trip)
  }

  // The form shows the trip that is on screen, wherever that came from.
  const [seenValues, setSeenValues] = useState<TripFormValues | null>(null)
  if (values !== seenValues) {
    setSeenValues(values)
    if (values) {
      // a default departure keeps following the clock
      setState((s) => ({ ...values, departure: values.departure === trip.departure ? s.departure : values.departure }))
      setSawTruck(true)
      const found = validateTrip(values, values.origin?.timezone ?? timeZone, now)
      if (Object.keys(found).length) {
        setChecked(2)
        setStep(stepOf(found))
      }
    }
  }

  // A message from the server can belong to the part that is not on screen.
  const [seenError, setSeenError] = useState(serverError)
  if (serverError !== seenError) {
    setSeenError(serverError)
    const fields = serverErrors(serverError)
    if (Object.keys(fields).length) setStep(stepOf(fields))
  }

  // After a failed attempt, go to the first field that needs a change.
  useEffect(() => {
    if (attempts) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus()
  }, [attempts])

  return (
    <form
      ref={formRef}
      noValidate
      aria-label="Trip details"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold">{onClose ? 'Change the trip' : 'Plan a trip'}</h2>
        <button
          type="button"
          onClick={onClose ?? fillExample}
          className="min-h-8 text-sm font-medium text-blue-800 underline-offset-2 hover:underline pointer-coarse:min-h-11"
        >
          {onClose ? 'Close' : 'Use an example trip'}
        </button>
      </div>

      <Steps<Step>
        current={step}
        onPick={openStep}
        steps={[
          {
            value: 1,
            label: 'Route',
            icon: 'pin',
            hint: firstStepIsFine ? formatTyped(trip.departure) : 'where and when',
            done: firstStepIsFine,
          },
          {
            value: 2,
            label: 'Truck',
            icon: 'van',
            hint: problems.load ? 'load and weight' : formatPounds(parseWeight(trip.load)),
            done: sawTruck && !problems.load && !problems.emptyWeight,
          },
        ]}
      />

      <div hidden={step !== 1} className="space-y-6">
        <PlaceInput
          label="Origin"
          value={state.origin}
          onChange={(origin) => update({ origin })}
          error={errors.origin}
          action={<LocateButton onFound={(origin) => update({ origin })} />}
        />
        <PlaceInput
          label="Destination"
          value={state.destination}
          onChange={(destination) => update({ destination })}
          error={errors.destination}
          end
          action={
            (state.origin || state.destination) && (
              <button
                type="button"
                onClick={() => update({ origin: state.destination, destination: state.origin })}
                className="flex min-h-8 items-center gap-1.5 text-sm font-medium text-blue-800 underline-offset-2 hover:underline pointer-coarse:min-h-11"
              >
                <Icon name="swap" className="-mt-0.5 h-4 w-4" />
                Swap with origin
              </button>
            )
          }
        />
        <DepartureField
          value={trip.departure}
          onChange={(departure) => update({ departure })}
          origin={state.origin}
          timeZone={timeZone}
          now={now}
          error={errors.departure}
        />
      </div>
      <div hidden={step !== 2} className="space-y-6">
        <WeightField
          label="Load weight"
          value={state.load}
          onChange={(load) => update({ load })}
          presets={LOAD_PRESETS}
          error={errors.load}
          help="Cargo only, so change it to yours. The wind rules get stricter over 30,000 and 40,000 lb."
        />
        <WeightField
          label="Empty truck weight"
          optional
          value={state.emptyWeight}
          onChange={(emptyWeight) => update({ emptyWeight })}
          presets={EMPTY_WEIGHT_PRESETS}
          error={errors.emptyWeight}
          help="Truck and trailer without cargo. The buttons are typical values. With a weight, the routes avoid roads with weight limits."
        />
        <div aria-live="polite" className="empty:hidden">
          {overweight && <Note>{overweight}</Note>}
        </div>
        <IntervalField value={state.interval} onChange={(interval) => update({ interval })} />
      </div>

      {/* On large screens the button stays in view while the form scrolls. */}
      <div className="bg-white lg:sticky lg:bottom-0 lg:z-10 lg:-mb-2 lg:py-3">
        <button
          type="submit"
          className="flex min-h-13 w-full items-center justify-center gap-2.5 rounded-md bg-sign-go px-4 pt-0.5 text-lg font-bold text-on-sign hover:bg-[#005643] active:bg-[#004736]"
        >
          {isLast && <Icon name="pin" className="-mt-0.5 h-5 w-5" />}
          {isLast ? 'Plan route' : 'Next'}
          {!isLast && <Icon name="next" className="-mt-0.5 h-5 w-5" />}
        </button>
      </div>
    </form>
  )
}
