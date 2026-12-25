import { memo, type RefObject, useEffect, useRef, useState } from 'react'
import type { Plan } from '../api/types'
import { loadMapMode, applyMapMode } from '../lib/mapMode'
import { MapController } from '../map/MapController'
import { MapModes } from './MapModes'

interface Props {
  plan: Plan | null
  routeId: string | null
  controllerRef: RefObject<MapController | null>
  onRouteClick: (routeId: string) => void
  onCheckpointClick: (routeId: string, index: number) => void
}

// React only mounts the map and hands over the plan. MapController does the rest.
function TripMap({ plan, routeId, controllerRef, onRouteClick, onCheckpointClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState(loadMapMode)
  const [tilted, setTilted] = useState(false)
  const callbacks = useRef({ onRouteClick, onCheckpointClick })
  useEffect(() => {
    callbacks.current = { onRouteClick, onCheckpointClick }
  }, [onRouteClick, onCheckpointClick])

  useEffect(() => {
    const controller = new MapController(containerRef.current!, {
      onRouteClick: (id) => callbacks.current.onRouteClick(id),
      onCheckpointClick: (id, index) => callbacks.current.onCheckpointClick(id, index),
    })
    controllerRef.current = controller
    return () => {
      controller.destroy()
      controllerRef.current = null
    }
  }, [controllerRef])

  useEffect(() => {
    if (plan) void controllerRef.current?.setPlan(plan)
    else controllerRef.current?.clearPlan()
  }, [plan, controllerRef])

  useEffect(() => {
    if (routeId) controllerRef.current?.selectRoute(routeId)
  }, [routeId, controllerRef])

  useEffect(() => {
    controllerRef.current?.setMode(mode)
    applyMapMode(mode)
  }, [mode, controllerRef])

  useEffect(() => controllerRef.current?.setTilt(tilted), [tilted, controllerRef])

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} id="map" className="h-full w-full" />
      <div className="absolute top-2.5 right-[52px] z-10 flex gap-2.5 pointer-coarse:right-16">
        {plan?.heatmap && (
          <button
            type="button"
            aria-pressed={tilted}
            aria-label="3D map"
            onClick={() => setTilted(!tilted)}
            className={`h-[31px] rounded px-2.5 pt-0.5 text-sm font-bold shadow-[0_0_0_2px_rgb(0_0_0/0.1)] pointer-coarse:h-11 ${
              tilted ? 'bg-ink text-white' : 'on-map bg-white hover:bg-slate-100'
            }`}
          >
            3D
          </button>
        )}
        <MapModes mode={mode} onPick={setMode} />
      </div>
    </div>
  )
}

export default memo(TripMap)
