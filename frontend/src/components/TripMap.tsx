import { memo, type RefObject, useEffect, useRef, useState } from 'react'
import type { Plan } from '../api/types'
import { loadMapMode, applyMapMode } from '../lib/mapMode'
import { MapController } from '../map/MapController'
import { Icon } from './Icon'
import { MapModes } from './MapModes'

interface Props {
  plan: Plan | null
  routeId: string | null
  controllerRef: RefObject<MapController | null>
  onRouteClick: (routeId: string) => void
  onCheckpointClick: (routeId: string, index: number) => void
  mapOnly: boolean
  onMapOnly: (mapOnly: boolean) => void
}

// React only mounts the map and hands over the plan. MapController does the rest.
function TripMap({ plan, routeId, controllerRef, onRouteClick, onCheckpointClick, mapOnly, onMapOnly }: Props) {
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
  useEffect(() => controllerRef.current?.hidePanels(mapOnly), [mapOnly, controllerRef])

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} id="map" className="h-full w-full" />
      <div className="absolute top-2.5 right-[52px] z-10 flex gap-2.5 pointer-coarse:right-16">
        {/* on phones the map has its own place in the page, so nothing covers it */}
        {plan && (
          <button
            type="button"
            aria-pressed={mapOnly}
            onClick={() => onMapOnly(!mapOnly)}
            className={`hidden h-[31px] items-center gap-1.5 rounded-lg px-3 text-sm font-semibold shadow-[0_1px_6px_rgb(0_0_0/0.18)] lg:flex pointer-coarse:h-11 ${
              mapOnly ? 'bg-ink text-white' : 'on-map bg-white hover:bg-slate-100'
            }`}
          >
            <Icon name={mapOnly ? 'show' : 'hide'} className="h-4 w-4" />
            {mapOnly ? 'Show panels' : 'Hide panels'}
          </button>
        )}
        {plan?.heatmap && (
          <button
            type="button"
            aria-pressed={tilted}
            aria-label="3D map"
            onClick={() => setTilted(!tilted)}
            className={`h-[31px] rounded-lg px-3 text-sm font-semibold shadow-[0_1px_6px_rgb(0_0_0/0.18)] pointer-coarse:h-11 ${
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
