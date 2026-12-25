import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react'
import { BetterDepartureCard, GoodDepartureNote } from './components/BetterDepartureCard'
import { CheckpointTable, CheckpointToggle } from './components/CheckpointTable'
import { Footer } from './components/Footer'
import { HeatmapPanel } from './components/HeatmapPanel'
import { MapBoundary } from './components/MapBoundary'
import { ErrorAlert, LoadingPlan, Note, OfflineBanner, ServerWakeBanner } from './components/Notices'
import { RankingRules, RoutesHeading, RecommendationBanner } from './components/RecommendationBanner'
import { RoadAlerts } from './components/RoadAlerts'
import { RouteCard } from './components/RouteCard'
import { RouteStrip } from './components/RouteStrip'
import { HeatmapSkeleton, MapSkeleton, RoutesSkeleton, TipSkeleton } from './components/Skeletons'
import { TripForm } from './components/TripForm'
import { TripSheet } from './components/TripSheet'
import { TripSummary } from './components/TripSummary'
import { useOnline } from './hooks/useOnline'
import { useServerWake } from './hooks/useServerWake'
import { useTripPlan } from './hooks/useTripPlan'
import { betterDeparture, goodDeparture } from './lib/betterDeparture'
import { planNotes } from './lib/notes'
import type { TripFormValues } from './lib/validate'
import type { MapController } from './map/MapController'

// MapLibre is about 1 MB, so it loads after the form is on screen.
const TripMap = lazy(() => import('./components/TripMap'))

const SLIDER_PLACE = 'p-4 pb-0 lg:absolute lg:inset-x-4 lg:bottom-4 lg:mx-auto lg:max-w-4xl lg:p-0'

export default function App() {
  const wake = useServerWake()
  const online = useOnline()
  const [editing, setEditing] = useState(true)
  const [routeId, setRouteId] = useState<string | null>(null) // null: the recommended one
  const [checkpoint, setCheckpoint] = useState<number | null>(null)
  const [listOpen, setListOpen] = useState(false) // the table of checkpoints
  const controllerRef = useRef<MapController | null>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // The form folds away while planning, so bring the progress, the answer or the error into view.
  function showTop() {
    window.scrollTo({ top: 0 }) // on phones the page scrolls, on large screens the panel
    if (panelRef.current) panelRef.current.scrollTop = 0
    topRef.current?.focus({ preventScroll: true })
  }

  const [formValues, setFormValues] = useState<TripFormValues | null>(null) // from a link, or of the plan on screen
  const { plan, error, isPending, values, trip, submit, cancel } = useTripPlan({
    onStart: () => {
      setEditing(false)
      setRouteId(null)
      setCheckpoint(null)
      setListOpen(false)
      showTop()
    },
    onFail: () => setEditing(true),
    onSettled: showTop,
    onForm: (values) => {
      setFormValues(values)
      setEditing(true)
      showTop()
    },
  })
  const better = useMemo(() => plan && betterDeparture(plan), [plan])
  const good = useMemo(() => plan && goodDeparture(plan), [plan])
  const route = plan?.routes.find((r) => r.id === routeId) ?? plan?.routes[0]

  const selectRoute = useCallback((id: string) => {
    setRouteId(id)
    setCheckpoint(null)
  }, [])
  const selectCheckpoint = useCallback((id: string, index: number) => {
    setRouteId(id)
    setCheckpoint(index)
    setListOpen(true)
    controllerRef.current?.focusCheckpoint(id, index)
  }, [])

  return (
    <div className="min-h-dvh bg-white text-ink">
      {plan && route && trip && <TripSheet plan={plan} route={route} trip={trip} />}
      <main className="grid print:hidden grid-cols-[minmax(0,1fr)] lg:h-dvh lg:grid-cols-[27.5rem_minmax(0,1fr)] lg:overflow-hidden">
        {/* One scrolling panel on large screens. Its right padding is smaller, because the 8px scrollbar makes up the rest. On phones it dissolves, so the map can sit between its two halves. */}
        <div
          ref={panelRef}
          className="contents bg-white lg:relative lg:block lg:h-dvh lg:scroll-pb-24 lg:overflow-y-auto lg:[scrollbar-gutter:stable]"
        >
          <div ref={topRef} tabIndex={-1} className="order-1 min-w-0 space-y-4 p-4 outline-none lg:p-5 lg:pr-3 lg:pb-4">
            <header className="flex items-center gap-3.5">
              <img src="/favicon.svg" alt="" className="h-13 w-13" />
              <div>
                <h1 className="text-[1.75rem] leading-none font-extrabold tracking-tight">MilesAssist</h1>
                <p className="mt-1 text-[15px] leading-tight text-slate-600">Weather-aware truck routing</p>
              </div>
            </header>
            {online ? <ServerWakeBanner state={wake} /> : <OfflineBanner hasPlan={Boolean(plan)} />}
            {error && values && <ErrorAlert error={error} onRetry={() => submit(values)} />}

            {trip && !editing && <TripSummary trip={trip} onEdit={() => setEditing(true)} onCancel={isPending ? cancel : undefined} />}
            {/* stays mounted while folded, so "Edit" brings back what was typed */}
            <div hidden={!editing} className="border-t border-slate-200 pt-4">
              <TripForm serverError={error} values={values ?? formValues} onSubmit={submit} onClose={plan && (() => setEditing(false))} />
            </div>

            <div aria-live="polite" className="space-y-4">
              {isPending && <LoadingPlan />}
              {isPending && <TipSkeleton />}
              {plan && <RecommendationBanner plan={plan} />}
              {better && values && (
                <BetterDepartureCard better={better} onPlan={() => submit({ ...values, departure: better.departure })} />
              )}
              {good && <GoodDepartureNote good={good} />}
              {plan && route && <RoadAlerts plan={plan} route={route} />}
              {plan && planNotes(plan, trip).map((note) => <Note key={note}>{note}</Note>)}
            </div>
          </div>
          <div className="order-3 min-w-0 space-y-5 p-4 lg:p-5 lg:pt-0 lg:pr-3">
            {isPending && <RoutesSkeleton />}
            {plan && route && (
              <>
                <div className="space-y-3">
                  {plan.routes.length > 1 && <RoutesHeading />}
                  <section aria-label="Route options" className="space-y-3 pt-2">
                    {plan.routes.map((r) => (
                      <RouteCard key={r.id} plan={plan} route={r} selected={r === route} onSelect={() => selectRoute(r.id)} />
                    ))}
                  </section>
                  <RankingRules routes={plan.routes} />
                </div>
                <div className="space-y-4 border-t border-slate-200 pt-5">
                  <RouteStrip plan={plan} route={route} selected={checkpoint} onSelect={(index) => selectCheckpoint(route.id, index)} />
                  <CheckpointToggle count={route.checkpoints.length} open={listOpen} onToggle={() => setListOpen(!listOpen)} />
                  {listOpen && (
                    <CheckpointTable
                      plan={plan}
                      route={route}
                      selected={checkpoint}
                      onSelect={(index) => (index === checkpoint ? setCheckpoint(null) : selectCheckpoint(route.id, index))}
                      onShowMap={() => document.getElementById('map')?.scrollIntoView({ block: 'center' })}
                    />
                  )}
                </div>
              </>
            )}
            {!trip && (
              <details className="border-t border-slate-200 pt-4 text-[15px] leading-normal text-slate-700">
                <summary className="cursor-pointer font-bold text-ink pointer-coarse:py-2">How it works</summary>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                  <li>Enter the trip, the departure time and the load.</li>
                  <li>You get three routes. Each checkpoint uses the forecast for the hour you reach it.</li>
                  <li>Wind, rain and snow are rated from Low to No Travel. Heavy loads get stricter wind rules.</li>
                  <li>We pick the route with the lowest weather risk. Drive time only decides when the risk is exactly the same.</li>
                </ol>
              </details>
            )}
            <Footer />
          </div>
        </div>

        {/* On phones the map only takes up space once there is a plan to show, or one on its way. */}
        <div className={`${plan || isPending ? '' : 'hidden lg:block'} order-2 lg:relative lg:h-dvh`}>
          <MapBoundary>
            <div className="relative h-[55dvh] min-h-72 border-y border-slate-200 bg-slate-200 lg:h-full lg:border-0">
              <MapSkeleton />
              <Suspense
                fallback={
                  <p role="status" className="sr-only">
                    Loading map…
                  </p>
                }
              >
                <TripMap
                  plan={plan ?? null}
                  routeId={route?.id ?? null}
                  controllerRef={controllerRef}
                  onRouteClick={selectRoute}
                  onCheckpointClick={selectCheckpoint}
                />
              </Suspense>
            </div>
            {!trip && (
              <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center">
                <span className="rounded-md bg-ink px-4 pt-2.5 pb-2 text-[15px] font-semibold text-white">
                  Your routes and the weather will show up here
                </span>
              </p>
            )}
            {isPending && (
              <div className={SLIDER_PLACE}>
                <HeatmapSkeleton />
              </div>
            )}
            {plan?.heatmap && route && (
              <div className={SLIDER_PLACE}>
                <HeatmapPanel key={plan.generated_at} plan={plan} heatmap={plan.heatmap} route={route} controllerRef={controllerRef} />
              </div>
            )}
          </MapBoundary>
        </div>
      </main>
    </div>
  )
}
