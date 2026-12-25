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

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} id="map" className="h-full w-full" />
      <MapModes mode={mode} onPick={setMode} />
    </div>
  )
}

export default memo(TripMap)
