import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BeforeYouGo } from './components/BeforeYouGo'
import { BetterDepartureCard } from './components/BetterDepartureCard'
import { CheckpointTable, CheckpointToggle } from './components/CheckpointTable'
import { Footer } from './components/Footer'
import { HeatmapPanel } from './components/HeatmapPanel'
import { Icon } from './components/Icon'
import { MapBoundary } from './components/MapBoundary'
import { ConnectionMessage, LoadingPlan, PlanProblem } from './components/Notices'
import { RankingRules, RoutesHeading, RecommendationBanner } from './components/RecommendationBanner'
import { RouteCard } from './components/RouteCard'
import { RouteStrip } from './components/RouteStrip'
import { RiskRules } from './components/RiskRules'
import { HeatmapSkeleton, MapSkeleton, RoutesSkeleton, TipSkeleton } from './components/Skeletons'
import { TripForm } from './components/TripForm'
import { TripSheet } from './components/TripSheet'
import { TripSummary } from './components/TripSummary'
import { useMoreBelow } from './hooks/useMoreBelow'
import { useOnline } from './hooks/useOnline'
import { useServerWake } from './hooks/useServerWake'
import { useTripPlan } from './hooks/useTripPlan'
import { betterDeparture, goodDeparture } from './lib/betterDeparture'
import { isLargeScreen } from './lib/screen'
import type { StopOnRoute } from './lib/truckStops'
import type { TripFormValues } from './lib/validate'
import type { MapController } from './map/MapController'

// MapLibre is about 1 MB, so it loads after the form is on screen.
const TripMap = lazy(() => import('./components/TripMap'))

const SLIDER_PLACE = 'p-4 pb-0 lg:absolute lg:right-3.5 lg:bottom-3.5 lg:left-[26.5rem] lg:p-0'

export default function App() {
  const wake = useServerWake()
  const online = useOnline()
  const [editing, setEditing] = useState(true)
  const [routeId, setRouteId] = useState<string | null>(null) // null: the recommended one
  const [checkpoint, setCheckpoint] = useState<number | null>(null)
  const [listOpen, setListOpen] = useState(false) // the table of checkpoints
  const [mapOnly, setMapOnly] = useState(false) // on large screens, where the panels cover the map
  const controllerRef = useRef<MapController | null>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  useMoreBelow(panelRef)

  // The form folds away while planning, so bring the progress, the answer or the error into view.
  function showTop() {
    window.scrollTo({ top: 0 }) // on phones the page scrolls, on large screens the panel
    if (panelRef.current) panelRef.current.scrollTop = 0
    topRef.current?.focus({ preventScroll: true })
  }

  const [formNumber, setFormNumber] = useState(0) // a new number is an empty form
  const [formValues, setFormValues] = useState<TripFormValues | null>(null) // from a link, or of the plan on screen
  const { plan, error, isPending, values, trip, submit, cancel, startOver } = useTripPlan({
    onStart: () => {
      setMapOnly(false)
      setEditing(false)
      setRouteId(null)
      setCheckpoint(null)
      setListOpen(false)
      showTop()
    },
    onFail: () => setEditing(true),
    onSettled: showTop,
    onForm: (values) => {
      setMapOnly(false)
      setFormValues(values)
      setEditing(true)
      showTop()
    },
  })
  function newTrip() {
    startOver()
    setFormNumber((n) => n + 1)
    controllerRef.current?.showCountry()
  }
  useEffect(() => {
    if (!mapOnly) return
    const showPanels = (e: KeyboardEvent) => e.key === 'Escape' && setMapOnly(false)
    document.addEventListener('keydown', showPanels)
    return () => document.removeEventListener('keydown', showPanels)
  }, [mapOnly])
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

  function showStop(stop: StopOnRoute) {
    const { id } = plan!.routes[0] // the break is about the recommended route
    selectRoute(id)
    controllerRef.current?.focusStop(id, stop)
    if (!isLargeScreen()) document.getElementById('map')?.scrollIntoView({ block: 'center' })
  }

  return (
    <div className="min-h-dvh bg-white text-ink">
      {plan && route && trip && <TripSheet plan={plan} route={route} trip={trip} />}
      <main
        data-map-only={mapOnly || undefined}
        className="grid print:hidden grid-cols-[minmax(0,1fr)] lg:relative lg:block lg:h-dvh lg:overflow-hidden"
      >
        {/* On large screens one panel that floats over the map and scrolls inside. On phones it dissolves, so the map can sit between its two halves. */}
        <div
          ref={panelRef}
          className={`contents bg-white lg:absolute lg:top-3.5 lg:left-3.5 lg:z-10 lg:block lg:max-h-[calc(100dvh-1.75rem)] lg:w-[24.75rem] lg:scroll-pt-18 lg:scroll-pb-24 lg:overflow-y-auto lg:rounded-3xl lg:shadow-[0_8px_32px_rgb(0_0_0/0.16)] lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden lg:transition-[opacity,translate,visibility] lg:duration-300 ${mapOnly ? 'lg:invisible lg:-translate-x-6 lg:opacity-0' : ''}`}
        >
          <header
            className={`panel-top flex items-center gap-2.5 px-4 pt-4 lg:px-5 lg:pt-5 short:pt-4 ${plan && !editing ? 'lg:sticky lg:top-0 lg:z-20 lg:pb-3 lg:pt-3.5' : ''}`}
          >
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            <h1 className="app-name text-[17px] leading-none font-semibold tracking-[-0.025em]">MilesAssist</h1>
            {/* takes the place of the name while the answer is out of sight */}
            {plan && !editing && (
              <button
                type="button"
                title="Back to the answer"
                onClick={() => panelRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                className="short-answer hidden min-h-8 text-[15px] font-semibold tracking-[-0.02em]"
              >
                {plan.recommendation.do_not_travel ? 'Do not travel' : `${plan.routes[0].label}, ${plan.routes[0].duration_label}`}
              </button>
            )}
            {trip && !isPending ? (
              <button
                type="button"
                onClick={newTrip}
                className="ml-auto flex min-h-9 items-center gap-1.5 rounded-full bg-slate-100 pr-4 pl-3 text-[13px] font-semibold hover:bg-slate-200 pointer-coarse:min-h-11"
              >
                <Icon name="plus" className="h-4 w-4" />
                New trip
              </button>
            ) : (
              <p className="ml-auto text-xs text-slate-600">Weather-aware truck routing</p>
            )}
          </header>
          <div
            ref={topRef}
            tabIndex={-1}
            className={`order-1 min-w-0 space-y-4 p-4 outline-none lg:p-5 lg:pb-4 short:space-y-3 ${plan && !editing ? 'lg:pt-1.5' : 'lg:pt-4 short:pt-3'}`}
          >
            <ConnectionMessage online={online} wake={wake} hasPlan={Boolean(plan)} />
            {error && values && <PlanProblem error={error} onRetry={() => submit(values)} />}

            {trip && !editing && <TripSummary trip={trip} onEdit={() => setEditing(true)} onCancel={isPending ? cancel : undefined} />}
            {/* stays mounted while folded, so "Edit" brings back what was typed */}
            <div hidden={!editing} className="pt-2 short:pt-0">
              <TripForm
                key={formNumber}
                serverError={error}
                values={values ?? formValues}
                onSubmit={submit}
                onClose={plan && (() => setEditing(false))}
              />
            </div>

            <div aria-live="polite" className="space-y-4">
              {isPending && <LoadingPlan />}
              {isPending && <TipSkeleton />}
              {plan && <RecommendationBanner plan={plan} good={good ?? null} onShowStop={showStop} />}
              {better && values && (
                <BetterDepartureCard plan={plan!} better={better} onPlan={() => submit({ ...values, departure: better.departure })} />
              )}
              {plan && route && <BeforeYouGo key={plan.generated_at} plan={plan} route={route} trip={trip} />}
            </div>
          </div>
          <div className="order-3 min-w-0 space-y-5 p-4 lg:p-5 lg:pt-0">
            {isPending && <RoutesSkeleton />}
            {plan && route && (
              <>
                <div className="space-y-3">
                  {plan.routes.length > 1 && <RoutesHeading />}
                  <section aria-label="Route options" className="space-y-2.5">
                    {plan.routes.map((r) => (
                      <RouteCard key={r.id} plan={plan} route={r} selected={r === route} onSelect={() => selectRoute(r.id)} />
                    ))}
                  </section>
                  <RankingRules routes={plan.routes} />
                  {trip && <RiskRules loadLb={trip.load_lb} />}
                </div>
                <div className="space-y-3">
                  <RouteStrip plan={plan} route={route} selected={checkpoint} onSelect={(index) => selectCheckpoint(route.id, index)} />
                  <div className="fold rounded-2xl bg-slate-100">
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
                </div>
              </>
            )}
            {!trip && (
              <details className="border-t border-slate-200 pt-4 text-[13px] leading-normal text-slate-700">
                <summary className="cursor-pointer font-semibold text-ink pointer-coarse:py-2">How it works</summary>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                  <li>Enter the trip, the departure time and the load.</li>
                  <li>You get three routes. Each checkpoint uses the forecast for the hour you reach it.</li>
                  <li>Wind, rain and snow are rated from Low to No Travel. Heavy loads get stricter wind rules.</li>
                  <li>We pick the route with the lowest weather risk. Drive time only decides when the risk is exactly the same.</li>
                </ol>
              </details>
            )}
            <Footer key={String(Boolean(plan))} open={Boolean(plan)} />
          </div>
          <div aria-hidden="true" className="fade-below pointer-events-none sticky bottom-0 -mt-12 hidden h-12 lg:block" />
        </div>

        {/* On phones the map only takes up space once there is a plan to show, or one on its way. */}
        <div className={`${plan || isPending ? '' : 'hidden lg:block'} order-2 lg:h-dvh`}>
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
                  mapOnly={mapOnly}
                  onMapOnly={setMapOnly}
                />
              </Suspense>
            </div>
            {isPending && (
              <div className={SLIDER_PLACE}>
                <HeatmapSkeleton />
              </div>
            )}
            {plan?.heatmap && route && (
              <div
                className={`${SLIDER_PLACE} lg:transition-[opacity,translate,visibility] lg:duration-300 ${mapOnly ? 'lg:invisible lg:translate-y-6 lg:opacity-0' : ''}`}
              >
                <HeatmapPanel key={plan.generated_at} plan={plan} heatmap={plan.heatmap} route={route} controllerRef={controllerRef} />
              </div>
            )}
          </MapBoundary>
        </div>
      </main>
    </div>
  )
}
