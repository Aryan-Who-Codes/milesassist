import type { ReactNode } from 'react'

/** One grey bar. Its size comes from the caller. */
const Bone = ({ className }: { className: string }) => <span className={`bone block ${className}`} />

/** Grey shapes in the places where the real things will be. They only appear when the wait is longer than a moment. */
function Skeleton({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`skeleton ${className}`} aria-hidden="true">
      {children}
    </div>
  )
}

/** The name of the route, the two times and the road between them. */
export function SignSkeleton() {
  return (
    <Skeleton className="rounded-[20px] bg-slate-100 p-4.5 short:p-4">
      <div className="flex items-center gap-3">
        <Bone className="h-11 w-11 rounded-xl" />
        <Bone className="h-6 w-44" />
      </div>
      <Bone className="mt-4 h-3 w-60" />
      <div className="mt-6 flex justify-between">
        <div className="space-y-2.5">
          <Bone className="h-6 w-28" />
          <Bone className="h-3 w-20" />
        </div>
        <div className="flex flex-col items-end space-y-2.5">
          <Bone className="h-6 w-28" />
          <Bone className="h-3 w-24" />
        </div>
      </div>
      <Bone className="mt-6 h-1.5 w-full" />
      <div className="mt-5 flex justify-between">
        <Bone className="h-3.5 w-24" />
        <Bone className="h-3.5 w-12" />
      </div>
    </Skeleton>
  )
}

/** Most plans have a tip about the time to leave. */
export function TipSkeleton() {
  return (
    <Skeleton className="space-y-2.5 rounded-2xl bg-slate-100 p-4">
      <Bone className="h-3 w-full" />
      <Bone className="h-3 w-4/5" />
    </Skeleton>
  )
}

export function RoutesSkeleton() {
  return (
    <Skeleton className="space-y-2.5">
      <Bone className="mb-4 h-4 w-20" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-[20px] bg-slate-100 p-4">
          <div className="flex items-center gap-3">
            <Bone className="h-11 w-11 shrink-0 rounded-xl" />
            <div className="space-y-2.5">
              <Bone className="h-4 w-24" />
              <Bone className="h-2.5 w-40" />
            </div>
          </div>
          <div className="mt-6 flex justify-between">
            <Bone className="h-5 w-28" />
            <Bone className="h-5 w-32" />
          </div>
          <Bone className="mt-4 h-1.5 w-full" />
          <Bone className="mt-4 h-3 w-36" />
          <div className="mt-6 flex justify-between">
            <Bone className="h-3 w-24" />
            <Bone className="h-3 w-24" />
          </div>
        </div>
      ))}
    </Skeleton>
  )
}

/** A quiet hill of bars, so it doesn't look like a real forecast. */
const HILL = Array.from({ length: 32 }, (_, i) => 30 + 45 * Math.sin((i / 31) * Math.PI))

export function HeatmapSkeleton() {
  return (
    <div className="on-map rounded-3xl bg-white p-4 shadow-[0_8px_32px_rgb(0_0_0/0.16)] sm:p-5 short:px-5 short:py-4">
      <Skeleton>
        <div className="flex items-center gap-4">
          <Bone className="h-12 w-12 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2.5">
            <Bone className="h-4 w-48" />
            <Bone className="h-3 w-64 max-w-full" />
          </div>
          <Bone className="h-10 w-30 max-sm:hidden" />
        </div>
        <Bone className="mt-5 h-3 w-64 max-w-full short:mt-3" />
        <div className="mt-6 flex h-16 items-end gap-1.5 short:mt-3 short:h-12 tall:h-20">
          {HILL.map((height, i) => (
            <span key={i} className="bone flex-1" style={{ height: `${height}%` }} />
          ))}
        </div>
        <div className="mt-10 flex gap-3.5 border-t border-slate-200 pt-4 short:mt-7">
          {[0, 1, 2, 3, 4].map((i) => (
            <Bone key={i} className="h-3 w-16" />
          ))}
        </div>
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
      {['w-32', 'w-44', 'w-36'].map((width) => (
        <div key={width} className="flex h-11 items-center pl-11">
          <Bone className={`h-3 ${width}`} />
        </div>
      ))}
    </Skeleton>
  )
}
