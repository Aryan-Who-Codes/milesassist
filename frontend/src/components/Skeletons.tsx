import type { ReactNode } from 'react'
import type { Checkpoint, Plan, RiskKey, Route } from '../api/types'
import { GoodDepartureNote } from './BetterDepartureCard'
import { CheckpointToggle } from './CheckpointTable'
import { HeatmapPanel } from './HeatmapPanel'
import { RankingRules, RoutesHeading, RecommendationSign } from './RecommendationBanner'
import { RouteCard } from './RouteCard'
import { RouteStrip } from './RouteStrip'

/**
 * Turns whatever is inside into grey bars (see .skeleton in index.css). The loading screen is made of the real components
 * with a sample plan, so every placeholder is as wide and as high as what replaces it, also after a component changes.
 */
export function Skeleton({ children }: { children: ReactNode }) {
  return (
    <div className="skeleton" aria-hidden="true" inert>
      {children}
    </div>
  )
}

const MILES: Record<RiskKey, number> = { low: 520, moderate: 0, high: 0, severe: 0, no_travel: 0 }
const STOP = { label: 'Denver, CO', lat: 0, lon: 0, timezone: 'America/Denver' }

const sampleCheckpoint = (_: unknown, i: number): Checkpoint => ({
  mile: i * 25,
  lat: 0,
  lon: 0,
  eta_utc: '2027-01-10T14:00:00Z',
  wind_mph: 12 + (i % 5),
  gust_mph: 0,
  rain_in_hr: 0,
  snow_in_hr: 0,
  risk: 'low',
  reason: '',
  from_mile: i * 25,
  to_mile: i * 25 + 25,
})

const sampleRoute = (id: string): Route => ({
  id,
  label: `Route ${id}`,
  extra: false,
  distance_miles: 520,
  duration_seconds: 30_600,
  duration_label: '8 h 30 min',
  arrival_utc: '2027-01-10T22:30:00Z',
  miles_by_risk: MILES,
  average_risk: 0,
  worst_risk: 'low',
  line: [],
  checkpoints: Array.from({ length: 21 }, sampleCheckpoint),
  recommended: id === 'A',
  fastest: false,
})

// Only its shape is ever seen.
const SAMPLE: Plan = {
  generated_at: '',
  departure_utc: '2027-01-10T14:00:00Z',
  origin: STOP,
  destination: STOP,
  routes: ['A', 'B', 'C'].map(sampleRoute),
  routes_note: null,
  recommendation: { reason: '', trade_off: '', do_not_travel: false },
  heatmap: null,
}

const nothing = () => {}
const noMap = { current: null }

export function SignSkeleton() {
  return (
    <Skeleton>
      <RecommendationSign plan={SAMPLE} />
    </Skeleton>
  )
}

/** Most plans have a tip about the time to leave. */
export function TipSkeleton() {
  return (
    <Skeleton>
      <GoodDepartureNote good={{ route: SAMPLE.routes[0], until: '2027-01-10T14:00', next: 1 }} />
    </Skeleton>
  )
}

export function RoutesSkeleton() {
  return (
    <Skeleton>
      <div className="space-y-5">
        <div className="space-y-3">
          <RoutesHeading />
          <div className="space-y-3 pt-2">
            {SAMPLE.routes.map((route, i) => (
              <RouteCard key={route.id} plan={SAMPLE} route={route} selected={i === 0} onSelect={nothing} />
            ))}
          </div>
          <RankingRules routes={SAMPLE.routes} />
        </div>
        <div className="space-y-4 border-t border-slate-200 pt-5">
          <RouteStrip plan={SAMPLE} route={SAMPLE.routes[0]} selected={null} onSelect={nothing} />
          <CheckpointToggle count={22} open={false} onToggle={nothing} />
        </div>
      </div>
    </Skeleton>
  )
}

export function HeatmapSkeleton() {
  return (
    <div className="rounded-lg bg-white shadow-[0_2px_14px_rgb(23_33_43/0.28)]">
      <Skeleton>
        <HeatmapPanel plan={SAMPLE} heatmap={{ cell_degrees: 1, hours: 48, cells: [] }} route={SAMPLE.routes[0]} controllerRef={noMap} />
      </Skeleton>
    </div>
  )
}

/** It lies under the map, which covers it as soon as it can draw. The boxes are the zoom buttons and the button for the map style. */
export function MapSkeleton() {
  return (
    <div aria-hidden="true" className="map-skeleton">
      <span className="map-skeleton-zoom" />
      <span className="map-skeleton-mode" />
    </div>
  )
}

/** Suggestions that are still on their way. */
export function SuggestionsSkeleton() {
  return (
    <Skeleton>
      {['Springfield, IL', 'Springfield, MO', 'West Springfield, MA'].map((name) => (
        <p key={name} className="flex min-h-11 items-center px-3">
          {name}
        </p>
      ))}
    </Skeleton>
  )
}
