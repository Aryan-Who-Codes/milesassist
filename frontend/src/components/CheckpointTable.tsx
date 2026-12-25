import { Fragment, useEffect, useId, useRef, useState } from 'react'
import type { Checkpoint, Plan, Route } from '../api/types'
import { formatClock, formatWind, zoneName } from '../lib/format'
import { RISK_BY_KEY } from '../lib/risk'
import { isLargeScreen } from '../lib/screen'
import { Icon } from './Icon'
import { RiskChip } from './RiskLabels'

const CELL = 'px-2 py-2 first:pl-3 last:pr-3 pointer-coarse:py-3.5'
const WIDE = `${CELL} hidden tabular-nums sm:table-cell` // on phones these are in the opened row

function Details({ checkpoint: c, onShowMap }: { checkpoint: Checkpoint; onShowMap: () => void }) {
  return (
    <>
      <p>
        <span className="font-semibold">Why {RISK_BY_KEY[c.risk].label}:</span> {c.reason}.
      </p>
      <p>
        {formatWind(c.wind_mph, c.gust_mph)}. Rain {c.rain_in_hr} in/hr. Snow {c.snow_in_hr} in/hr.
      </p>
      <p className="text-slate-600">
        Stands for miles {Math.round(c.from_mile)} to {Math.round(c.to_mile)}. The rating uses steady wind, not gusts.
      </p>
      {/* on large screens the map is always in view */}
      <button type="button" onClick={onShowMap} className="min-h-11 rounded-md bg-ink px-4 font-bold text-white lg:hidden">
        Show on map
      </button>
    </>
  )
}

interface ToggleProps {
  count: number
  open: boolean
  onToggle: () => void
}

export function CheckpointToggle({ count, open, onToggle }: ToggleProps) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-slate-100 pt-0.5 text-[15px] font-bold hover:bg-slate-200"
    >
      {open ? 'Hide the checkpoints' : `Show all ${count} checkpoints`}
      <Icon name="down" className={`-mt-0.5 h-5 w-5 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  )
}

interface Props {
  plan: Plan
  route: Route
  selected: number | null // position in route.checkpoints
  onSelect: (index: number) => void
  onShowMap: () => void
}

export function CheckpointTable({ plan, route, selected, onSelect, onShowMap }: Props) {
  const titleId = useId()
  const { timezone } = plan.origin
  const [onlyRisky, setOnlyRisky] = useState(false)
  const scrollerRef = useRef<HTMLDivElement>(null)
  // The list scrolls in its own box, so a checkpoint picked on the map has to be brought into view.
  useEffect(() => {
    const box = scrollerRef.current
    const row = selected === null ? null : box?.querySelector<HTMLElement>(`[data-index="${selected}"]`)
    if (!box || !row) return
    box.scrollTop = Math.max(0, row.offsetTop - 110)
    // Phones stay at the map, where the checkpoint was tapped.
    if (isLargeScreen()) box.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const [hasMore, setHasMore] = useState(false) // rows below the edge of the box
  const checkMore = () => {
    const box = scrollerRef.current
    if (box) setHasMore(box.scrollHeight - box.clientHeight - box.scrollTop > 4)
  }
  useEffect(checkMore) // after every change: another route, an opened row or the filter
  const riskyCount = route.checkpoints.filter((c) => c.risk !== 'low').length
  const canFilter = riskyCount > 0 && riskyCount < route.checkpoints.length
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="text-lg font-bold">
        {route.label}: {route.checkpoints.length} checkpoints
      </h2>
      <p className="mt-0.5 text-sm text-slate-600">
        All times are in {zoneName(timezone)}, the origin's time zone. Open a row to see why it got its rating.
      </p>
      {canFilter && (
        <button
          type="button"
          aria-pressed={onlyRisky}
          onClick={() => setOnlyRisky(!onlyRisky)}
          className={`mt-2 min-h-8 rounded-md px-2.5 pt-0.5 text-sm font-medium pointer-coarse:min-h-11 ${
            onlyRisky ? 'bg-ink text-white' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
          }`}
        >
          Only Moderate or worse ({riskyCount})
        </button>
      )}
      <div className="relative mt-3">
        <div
          ref={scrollerRef}
          onScroll={checkMore}
          className="checkpoint-list relative overflow-hidden rounded-lg border border-slate-300 lg:max-h-[25rem] lg:overflow-y-auto"
        >
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-100 shadow-[0_1px_0_var(--color-slate-300)] text-xs text-slate-700">
              <tr>
                <th scope="col" className={CELL}>
                  Mile
                </th>
                <th scope="col" className={CELL}>
                  Arrives ({zoneName(timezone, 'shortGeneric')})
                </th>
                <th scope="col" className={CELL}>
                  Risk
                </th>
                <th scope="col" className={WIDE}>
                  <Icon name="wind" className="mb-1 block h-5 w-5" />
                  Wind mph
                </th>
                <th scope="col" className={WIDE}>
                  <Icon name="rain" className="mb-1 block h-5 w-5" />
                  Rain in/hr
                </th>
                <th scope="col" className={WIDE}>
                  <Icon name="snow" className="mb-1 block h-5 w-5" />
                  Snow in/hr
                </th>
              </tr>
            </thead>
            <tbody>
              {route.checkpoints.map((c, index) => {
                const open = selected === index
                if (canFilter && onlyRisky && c.risk === 'low' && !open) return null // one opened on the map still shows
                return (
                  <Fragment key={index}>
                    <tr
                      data-index={index}
                      onClick={() => onSelect(index)}
                      className={`cursor-pointer border-t border-slate-200 ${open ? 'bg-slate-100' : 'hover:bg-slate-50'}`}
                    >
                      <td className={CELL}>
                        {/* the row is clickable too, but a keyboard needs a button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelect(index)
                          }}
                          aria-expanded={open}
                          aria-label={`Mile ${Math.round(c.mile).toLocaleString('en-US')} details`}
                          className="min-h-6 min-w-8 text-left font-bold text-ink tabular-nums underline-offset-2 hover:underline"
                        >
                          {Math.round(c.mile).toLocaleString('en-US')}
                        </button>
                      </td>
                      <td className={`${CELL} whitespace-nowrap tabular-nums`}>{formatClock(c.eta_utc, timezone)}</td>
                      <td className={CELL}>
                        <RiskChip risk={c.risk} />
                      </td>
                      <td className={WIDE}>{c.wind_mph}</td>
                      <td className={WIDE}>{c.rain_in_hr}</td>
                      <td className={WIDE}>{c.snow_in_hr}</td>
                    </tr>
                    {open && (
                      <tr className="bg-slate-100">
                        <td colSpan={6} className="space-y-1.5 px-3 pb-3">
                          <Details checkpoint={c} onShowMap={onShowMap} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute right-2 bottom-px left-px h-16 rounded-bl-lg bg-linear-to-t from-white to-white/0 transition-opacity duration-200 ${hasMore ? '' : 'opacity-0'}`}
        />
      </div>
    </section>
  )
}
