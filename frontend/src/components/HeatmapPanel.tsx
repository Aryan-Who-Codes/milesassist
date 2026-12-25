import { type ReactNode, type RefObject, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Heatmap, Plan, Route } from '../api/types'
import type { MapController } from '../map/MapController'
import { formatSliderTime, formatTick } from '../lib/format'
import { truckPose, truckRisk } from '../lib/geo'
import { RISK_BY_KEY, RISK_LEVELS, riskHeat, type RiskMeta } from '../lib/risk'
import { lightAt } from '../lib/sun'
import { worstByHour } from '../lib/timeline'
import { Icon } from './Icon'
import { RiskSwatch } from './RiskLabels'

const DRIVING_STEP_MS = 750 // one hour on the road, slow enough to follow the truck
const RIDING_STEP_MS = 3000 // from close by, the same speed would be a blur
const PARKED_STEP_MS = 250 // after the arrival only the weather changes
const TICKS = [0, 12, 24, 36, 48]
/** The middle of the thumb, which is 24 px wide, at that hour. */
const thumbAt = (hour: number, hours: number) => `calc(12px + (100% - 24px) * ${hour / hours})`

const BAR_HEIGHTS = [18, 45, 65, 82, 100] // percent, from Low to No Travel

interface Props {
  plan: Plan
  heatmap: Heatmap
  route: Route
  controllerRef: RefObject<MapController | null>
}

function Answer({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex h-5 items-center gap-1.5 whitespace-nowrap">
      <dt>{name}:</dt>
      <dd className="flex items-center gap-1.5 font-bold text-ink">{children}</dd>
    </div>
  )
}

const RiskName = ({ risk }: { risk: RiskMeta }) => (
  <>
    <RiskSwatch risk={risk} heat />
    <span>{risk.label}</span>
  </>
)

/** The 0-48 h slider. It talks to the map directly, so dragging re-renders nothing but this panel. */
export function HeatmapPanel({ plan, heatmap, route, controllerRef }: Props) {
  const id = useId()
  const [hour, setHour] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [riding, setRiding] = useState(false)
  const hourRef = useRef(0)
  const arrival = route.duration_seconds / 3600
  const arrives = arrival <= heatmap.hours // long trips end after the forecast map

  const show = useCallback(
    (next: number, ...glideMs: [number?]) => {
      hourRef.current = next
      setHour(next)
      controllerRef.current?.setHour(next, ...glideMs)
    },
    [controllerRef],
  )

  useEffect(() => {
    if (!playing) return
    let timer = 0
    const step = () => {
      const hour = hourRef.current
      if (riding && hour >= arrival) {
        setPlaying(false)
        controllerRef.current?.stopRide()
        return
      }
      const ms = hour >= arrival ? PARKED_STEP_MS : riding ? RIDING_STEP_MS : DRIVING_STEP_MS
      if (hour >= heatmap.hours)
        show(0, 0) // starts over without driving back
      else show(hour + 1, ms)
      timer = window.setTimeout(step, ms) // as long as the glide, so the truck never stops on the way
    }
    step()
    return () => clearTimeout(timer)
  }, [playing, riding, show, arrival, heatmap.hours, controllerRef])

  function toggleRide() {
    if (riding) {
      controllerRef.current?.stopRide()
      setPlaying(false)
      return
    }
    if (hourRef.current >= arrival) show(0, 0) // the ride is over, so it starts again
    controllerRef.current?.startRide(() => setRiding(false))
    setRiding(true)
    setPlaying(true)
  }

  const levels = useMemo(() => worstByHour(heatmap), [heatmap])
  const worst = RISK_LEVELS[levels[hour]]
  const [lon, lat] = useMemo(() => (route.line.length ? truckPose(route, plan.departure_utc, hour).position : [0, 0]), [route, plan, hour])
  const light = lightAt(Date.parse(plan.departure_utc) + hour * 3_600_000, lat, lon)
  const time = formatSliderTime(plan.departure_utc, hour, plan.origin.timezone)

  return (
    <section
      aria-label="Forecast map"
      className="on-map rounded-3xl bg-white p-4 shadow-[0_8px_32px_rgb(0_0_0/0.16)] sm:p-5 short:px-5 short:py-4"
    >
      {/* now */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <button
          type="button"
          onClick={() => setPlaying(!playing)}
          aria-label={playing ? 'Pause the forecast' : 'Play the forecast'}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-white hover:bg-ink-soft"
        >
          <Icon name={playing ? 'pause' : 'play'} className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="sr-only">
            Forecast map
          </label>
          <output
            htmlFor={id}
            aria-live="off"
            className="flex items-baseline gap-2 text-lg leading-tight font-semibold tracking-[-0.025em] whitespace-nowrap tabular-nums max-sm:text-base"
          >
            {time}
            <span className="text-[13px] font-medium tracking-normal text-slate-600 max-[22rem]:hidden">
              {hour ? `+${hour} h` : 'start'}
              <span className="hidden sm:inline">, {light}</span>
            </span>
          </output>
          {/* Two answers, because they often differ: the storm can be near the routes without the truck ever meeting it. */}
          <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-600">
            <Answer name={hour > arrival ? 'Your truck' : 'On your road'}>
              {hour > arrival ? <span>has arrived</span> : <RiskName risk={RISK_BY_KEY[truckRisk(route, plan.departure_utc, hour)]} />}
            </Answer>
            <Answer name="Worst nearby">{worst ? <RiskName risk={worst} /> : <span>no forecast</span>}</Answer>
          </dl>
        </div>
        <button
          type="button"
          aria-pressed={riding}
          onClick={toggleRide}
          className={`flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-semibold max-sm:w-full pointer-coarse:min-h-11 ${
            riding ? 'bg-ink text-white' : 'bg-slate-100 hover:bg-slate-200'
          }`}
        >
          <Icon name="van" className="h-[18px] w-[18px]" />
          {riding ? 'End ride' : 'Ride along'}
        </button>
      </div>

      {/* One bar per hour, higher and darker when the weather is worse. The slider lies over them. */}
      <h2 className="mt-5 text-[13px] leading-tight font-semibold tracking-normal short:mt-3">
        Worst weather around your routes, hour by hour
      </h2>
      <div className="relative mt-2 h-24 short:mt-1 short:h-17 tall:h-28">
        <div className="absolute inset-x-3 top-5 bottom-5" aria-hidden="true">
          {levels.map((level, i) => (
            <span
              key={i}
              className="risk-bar absolute bottom-0 -translate-x-1/2 rounded-full"
              style={{
                left: `${(i / heatmap.hours) * 100}%`,
                width: `${72 / heatmap.hours}%`,
                height: `${BAR_HEIGHTS[level] ?? 30}%`,
                background: RISK_LEVELS[level] ? riskHeat(RISK_LEVELS[level]) : 'var(--color-slate-200)',
              }}
            />
          ))}
        </div>
        <span aria-hidden="true" className="absolute inset-x-3 bottom-[13px] h-px bg-slate-300" />
        {/* The hours on the road are a road. The bars all keep their full colour, because a paler one would look like calmer weather. */}
        <span
          aria-hidden="true"
          className="absolute bottom-[11px] left-3 h-[5px] rounded-full bg-ink"
          style={{ width: arrives ? `calc((100% - 24px) * ${arrival / heatmap.hours})` : 'calc(100% - 24px)' }}
        />
        {arrives && (
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-3.5 border-l-2 border-dotted border-ink"
            style={{ left: thumbAt(arrival, heatmap.hours) }}
          >
            <span
              className={`absolute top-0 flex items-center gap-1 text-[13px] leading-none font-semibold whitespace-nowrap ${arrival > 30 ? 'right-1.5' : 'left-1.5'}`}
            >
              <Icon name="flag" className="h-3.5 w-3.5" />
              {route.label} arrives
            </span>
          </span>
        )}
        <input
          id={id}
          type="range"
          min={0}
          max={heatmap.hours}
          value={hour}
          onChange={(e) => show(Number(e.target.value))}
          onPointerDown={() => setPlaying(false)}
          aria-valuetext={`${time}, ${hour} hours after departure`}
          className="heat-slider absolute inset-0"
        />
      </div>
      <div className="relative mt-1 h-4 text-xs text-slate-600 tabular-nums" aria-hidden="true">
        {TICKS.map((tick) => (
          <span
            key={tick}
            className={`absolute whitespace-nowrap ${tick === 0 ? '' : tick === heatmap.hours ? '-translate-x-full' : '-translate-x-1/2'} ${tick % 24 ? 'hidden sm:inline' : ''}`}
            style={{ left: tick === 0 ? 4 : tick === heatmap.hours ? 'calc(100% - 4px)' : thumbAt(tick, heatmap.hours) }}
          >
            {formatTick(plan.departure_utc, tick, plan.origin.timezone)}
          </span>
        ))}
      </div>

      {/* what the colours, the squares and the dots mean */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t border-slate-200 pt-3.5 text-xs text-slate-600 short:mt-3 short:pt-3">
        <ul aria-label="Legend" className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-ink">
          {RISK_LEVELS.map((risk) => (
            <li key={risk.key} className="flex items-center gap-1.5">
              <RiskSwatch risk={risk} heat />
              <span>{risk.label}</span>
            </li>
          ))}
        </ul>
        <p title="Squares on the map: the hour you choose here. Dots: the weather when you get there.">
          Squares: this hour. Dots: when you get there.
        </p>
      </div>
    </section>
  )
}
