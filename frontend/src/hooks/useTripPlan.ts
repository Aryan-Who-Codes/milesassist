import { useEffect, useEffectEvent, useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import { type ApiError, planTrip } from '../api/client'
import type { Plan, PlanRequest } from '../api/types'
import { readTripHash, tripHash } from '../lib/tripLink'
import { toPlanRequest, type TripFormValues, validateTrip } from '../lib/validate'

interface Job {
  id: string
  values: TripFormValues
  request: PlanRequest
  known?: Plan // from an earlier visit to this entry of the browser history
}

interface Callbacks {
  onStart: () => void
  onFail: () => void
  onSettled: () => void
  onForm: (values: TripFormValues | null) => void // back to the form, filled in when the values are known
}

const APP_NAME = 'MilesAssist'
const pageTitle = document.title
const entryId = () => (history.state as { id?: string } | null)?.id
const withoutHash = () => location.pathname + location.search

/**
 * Plans trips and keeps the browser's history in step. Every plan is an entry with the trip in its address, so Back, Forward,
 * reload and a shared link all work. Plans of this visit are kept: Back and Forward need no request. A reload gets new weather.
 */
export function useTripPlan({ onStart, onFail, onSettled, onForm }: Callbacks) {
  const entries = useRef(new Map<string, { values: TripFormValues; plan?: Plan }>())
  const currentId = useRef<string | null>(null) // an answer for anything else came too late
  const abort = useRef<AbortController | null>(null)
  const started = useRef(false)

  const { mutate, reset, data, error, isPending, variables } = useMutation<Plan, ApiError, Job>({
    mutationFn: async ({ id, values, request, known }) => {
      if (known) return known
      abort.current = new AbortController()
      const plan = await planTrip(request, abort.current.signal)
      entries.current.set(id, { values, plan })
      return plan
    },
    onMutate: onStart,
    onError: (_error, { id }) => id === currentId.current && onFail(),
    onSettled: (_plan, _error, { id }) => id === currentId.current && onSettled(),
  })

  function run(id: string, values: TripFormValues) {
    abort.current?.abort()
    currentId.current = id
    const known = entries.current.get(id)?.plan
    if (!known) entries.current.set(id, { values })
    document.title = `${values.origin!.title} to ${values.destination!.title} | ${APP_NAME}`
    mutate({ id, values, request: toPlanRequest(values), known })
  }

  /** `values` have to be valid. */
  function submit(values: TripFormValues) {
    const here = entryId()
    const id = crypto.randomUUID?.() ?? String(Math.random())
    // A search that failed or was cancelled is not worth going back to.
    const isUnfinished = here !== undefined && !entries.current.get(here)?.plan
    history[isUnfinished ? 'replaceState' : 'pushState']({ id }, '', tripHash(values) ?? withoutHash())
    run(id, values)
  }

  function showForm(values: TripFormValues | null) {
    abort.current?.abort()
    currentId.current = null
    reset()
    document.title = pageTitle
    onForm(values)
  }

  function cancel() {
    const id = entryId()
    if (id) entries.current.delete(id)
    history.replaceState({ id: id ?? 'cancelled' }, '', withoutHash())
    showForm(null)
  }

  /** An entry of its own, so Back returns to the plan that was on screen. */
  function startOver() {
    history.pushState(null, '', withoutHash())
    showForm(null)
  }

  const showEntry = useEffectEvent(() => {
    const id = entryId()
    const entry = id === undefined ? undefined : entries.current.get(id)
    const values = entry?.values ?? readTripHash(location.hash)
    if (id && entry?.plan) return run(id, entry.values)
    if (!values) return showForm(null)
    // For example a departure that has passed: the driver has to choose a new one.
    if (Object.keys(validateTrip(values, values.origin!.timezone, new Date())).length) return showForm(values)
    const newId = id ?? crypto.randomUUID?.() ?? String(Math.random())
    history.replaceState({ id: newId }, '')
    run(newId, values)
  })

  useEffect(() => {
    if (!started.current && location.hash) showEntry()
    started.current = true
    const onPopState = () => showEntry()
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  return { plan: data, error, isPending, values: variables?.values, trip: variables?.request, submit, cancel, startOver }
}
