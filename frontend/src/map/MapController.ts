// All MapLibre code lives here, outside React. The slider calls setHour() directly, so dragging it
// re-renders no component on the map side; only the cells whose risk changed are repainted.
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  AttributionControl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type IControl,
  LngLatBounds,
  type LngLatLike,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl'
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry } from 'geojson'
import type { Checkpoint, Plan, Route } from '../api/types'
import { formatSliderTime, formatTime, formatWind } from '../lib/format'
import type { StopOnRoute } from '../lib/truckStops'
import { tagPosition, type TruckPose, truckPose } from '../lib/geo'
import { CAUSES, RISK_BY_KEY, RISK_LEVELS, type RiskMeta, routeColor, routeShades } from '../lib/risk'
import type { MapMode } from '../lib/mapMode'
import { isLargeScreen } from '../lib/screen'
import { HeatmapTimeline, UNKNOWN } from '../lib/timeline'
import { truckModel } from './truckModel'

setWorkerUrl(workerUrl) // MapLibre's worker is a separate file, and Vite decides where it ends up

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const STYLE_TIMEOUT_MS = 8000
const MAP_TINTS = {
  background: '#f3f3f4',
  park: '#ececee',
  landcover_wood: '#eaeaec',
  landuse_residential: '#e8e8eb',
  water: '#d2d8de',
  waterway: '#d2d8de',
  highway_major_subtle: '#dddde1',
  highway_motorway_subtle: '#c5c5cc',
  highway_motorway_casing: '#c5c5cc',
}
/** The dark map is the same map in other colours, so it needs no second download. The first match counts. */
const DARK_TINTS: [RegExp, string][] = [
  [/^background|pier/, '#2b2c31'],
  [/^water/, '#141c26'], // darker than the land and a little blue, so a lake is not a hole
  [/^(park|landcover)/, '#2f3136'],
  [/^(landuse|building|aeroway)/, '#36373d'],
  [/^highway_(major|motorway)/, '#74757f'],
  [/^boundary/, '#a3a4ae'],
  [/./, '#4d4e56'],
]
// Without a key, the same colours at every zoom, and also over the lakes and Canada, where the photos of the USGS have holes.
// This is the layer of 2016, the one that is free for every use (CC BY 4.0).
const PHOTO_TILES = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
const PHOTO_CREDIT =
  '<a href="https://s2maps.eu" target="_blank">Sentinel-2 cloudless</a> by <a href="https://eox.at" target="_blank">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017)'
const PHOTO_MAX_ZOOM = 14 // one pixel is 10 m, closer tiles show nothing more
const CELL_OPACITY = 0.62
const COLOR_FADE_MS = 350 // MapLibre takes 300 ms
const CELL_EDGE_OPACITY = 0.7
/** When the background map doesn't come, the routes and the weather are drawn on a plain background. */
const PLAIN_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e8eaed' } }],
}
const US_BOUNDS: [number, number, number, number] = [-125, 24.5, -66.5, 49.5]
/** The whole country, next to the panel. */
const usRoom = (panel: number) => ({ top: 30, right: 30, bottom: 30, left: panel ? panel + 20 : 30 })
const TRANSPARENT = 'rgba(0,0,0,0)'
const TAP_SLOP_PX = 8 // fingers are wider than a route line
const GLIDE_MS = 500
const TILT = 50 // degrees, for the 3D map
const TOWER_SHARE = 0.35 // how high a tower gets per risk level, as a share of its width
const OPENING = 1.15 // squares this near the truck, counted in squares, stay flat, or they would hide it
const TRUCK_PX = { from: 5.5, small: 11, to: 7.4, big: 21 } // its width on screen, between these two zooms
const RIDE = { zoom: 7.4, pitch: 60 }
const RIDE_LAG_MS = 450 // the camera follows the truck softly, like a car on a long rope
const SOURCES = ['heatmap', 'towers', 'truck', 'routes', 'driven', 'checkpoints', 'letters']

const animationMs = (ms: number) => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms)

/** MapLibre's types can't follow expressions that are built from arrays. */
const expr = (parts: unknown[]) => parts as unknown as ExpressionSpecification
const colorByLevel = (level: unknown[], pick: (risk: RiskMeta) => string) =>
  expr(['match', level, ...RISK_LEVELS.flatMap((risk) => [risk.level, pick(risk)]), TRANSPARENT])

/** One value for Low, another for everything above it. */
const byRisk = <T extends number | string>(low: T, risky: T) => ['case', ['==', ['get', 'level'], 0], low, risky]

const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })
const feature = (geometry: Geometry, properties: GeoJsonProperties, id?: number): Feature => ({
  type: 'Feature',
  id,
  geometry,
  properties,
})

function element(tag: string, className: string, text = ''): HTMLElement {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = text
  return el
}

function truckElement(): HTMLElement {
  const el = element('div', 'truck-marker')
  el.role = 'img'
  el.ariaLabel = 'Your truck'
  // seen from above, pointing north: halo, trailer, cab, windshield and mirrors
  el.innerHTML = `<svg viewBox="0 0 56 56" aria-hidden="true">
    <circle class="halo" cx="28" cy="28" r="25" />
    <rect class="trailer" x="21" y="20" width="14" height="29" rx="1.5" />
    <path class="ribs" d="M21 27h14M21 34h14M21 41h14" />
    <path class="mirrors" d="M19.5 11.5h17" />
    <path class="cab" d="M22 18.5V10a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v8.5z" />
    <path class="glass" d="M23.8 13.2 25 10h6l1.2 3.2z" />
  </svg>`
  return el
}

/** A button under the zoom buttons that brings the whole trip back into view. */
class FitControl implements IControl {
  private box = element('div', 'maplibregl-ctrl maplibregl-ctrl-group')

  constructor(onClick: () => void) {
    const button = element('button', 'fit-button')
    button.title = button.ariaLabel = 'Show all routes'
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>`
    button.addEventListener('click', onClick)
    this.box.append(button)
  }

  onAdd(): HTMLElement {
    return this.box
  }

  onRemove(): void {
    this.box.remove()
  }
}

export interface MapCallbacks {
  onRouteClick(routeId: string): void
  onCheckpointClick(routeId: string, index: number): void
}

/** The map fills a large screen, and this much of its left side lies under the panel with the answer. */
const PANEL_WIDTH = 424

export class MapController {
  private map: MapLibreMap
  private callbacks: MapCallbacks
  private ready: Promise<void>
  private styleTimer: number
  private resizeTimer = 0
  private layersAdded = false
  private destroyed = false
  private mode: MapMode = 'map'
  private baseColors = new Map<string, { property: string; value: unknown }[]>() // of the normal map, to go back to it
  private plan: Plan | null = null
  private timeline: HeatmapTimeline | null = null
  private hour = 0
  private truckHour = 0 // runs after `hour`, see glideTruck()
  private frame = 0
  private pose: TruckPose | null = null
  private opened = '' // the squares that are flat because the truck is there
  private tilted = false
  private panelsHidden = false
  private moved = false // by the driver, who then decides what is on the map
  private rideFrame = 0
  private onRideEnd: (() => void) | null = null // set while the camera rides along
  private routeId = ''
  private labels: Marker[] = [] // Start, End and one name tag per route
  private truck = new Marker({ element: truckElement(), rotationAlignment: 'map' })
  private fit = new FitControl(() => this.showWholeTrip()) // only on the map while there are routes to show
  private popup = new Popup({ maxWidth: '300px', offset: 14, focusAfterOpen: false })
  private stopDot = new Marker({ element: element('div', 'stop-dot') }) // the truck stop that the popup is about
  private cellTip = new Popup({ closeButton: false, closeOnClick: false, offset: 10, className: 'cell-tip' })

  constructor(container: HTMLElement, callbacks: MapCallbacks) {
    this.callbacks = callbacks
    this.map = new MapLibreMap({
      container,
      style: STYLE_URL,
      bounds: US_BOUNDS,
      fitBoundsOptions: { padding: usRoom(isLargeScreen() ? PANEL_WIDTH : 0) },
      attributionControl: false,
      dragRotate: false,
      cooperativeGestures: !isLargeScreen(), // on phones one finger scrolls the page, two move the map
    })
    this.map.touchZoomRotate.disableRotation()
    this.map.getCanvas().style.opacity = '0' // see reveal()
    this.map.on('movestart', (e) => {
      if (e.originalEvent) this.moved = true
    })
    // A window with another size: the whole trip stays in view, unless the driver was looking at something else.
    this.map.on('resize', () => {
      // a phone that is turned, or a window that gets narrow, needs the other way of scrolling too
      this.map.cooperativeGestures[isLargeScreen() ? 'disable' : 'enable']()
      clearTimeout(this.resizeTimer)
      this.resizeTimer = window.setTimeout(() => {
        if (this.destroyed || this.moved || this.onRideEnd || this.popup.isOpen()) return
        if (this.plan) this.fitToRoutes(this.plan)
        else this.showCountry()
      }, 200)
    })
    // An open checkpoint would half cover the name tags.
    this.popup.on('open', () => container.classList.add('checkpoint-open'))
    this.popup.on('close', () => {
      container.classList.remove('checkpoint-open')
      this.stopDot.remove()
    })
    this.map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    this.map.addControl(new AttributionControl({ compact: true }), 'bottom-left') // index.css moves it to the top on large screens
    this.styleTimer = window.setTimeout(() => this.map.setStyle(PLAIN_STYLE, { diff: false }), STYLE_TIMEOUT_MS)
    this.ready = new Promise((resolve) => {
      this.map.once('style.load', () => {
        clearTimeout(this.styleTimer)
        if (!this.destroyed) {
          this.tintMap()
          this.addLayers()
          this.paintMode()
          window.setTimeout(() => this.reveal(), this.mode === 'map' ? 0 : COLOR_FADE_MS)
        }
        resolve()
      })
    })
  }

  async setPlan(plan: Plan): Promise<void> {
    this.plan = plan
    await this.ready
    if (this.destroyed || this.plan !== plan) return // replaced or cleared while the map was loading
    this.map.resize() // on phones the map was hidden until now
    this.hour = 0
    this.truckHour = 0
    cancelAnimationFrame(this.frame)
    this.timeline = plan.heatmap && new HeatmapTimeline(plan.heatmap)
    this.stopRide()
    this.source('heatmap').setData(cellSquares(plan))
    this.source('routes').setData(routeLines(plan))
    this.source('checkpoints').setData(checkpointDots(plan))
    this.source('letters').setData(checkpointDots(plan))
    this.paintCells()
    this.drawTowers()
    this.placeLabels(plan)
    if (plan.heatmap) this.truck.setLngLat([plan.origin.lon, plan.origin.lat]).addTo(this.map)
    this.showRoute(this.routeId || plan.routes[0].id)
    this.fitToRoutes(plan)
    if (!this.map.hasControl(this.fit)) this.map.addControl(this.fit, 'top-right')
  }

  clearPlan(): void {
    this.plan = null
    this.timeline = null
    this.routeId = ''
    if (this.destroyed || !this.layersAdded) return
    this.stopRide()
    this.popup.remove()
    this.cellTip.remove()
    this.truck.remove()
    if (this.map.hasControl(this.fit)) this.map.removeControl(this.fit)
    this.labels.forEach((label) => label.remove())
    SOURCES.forEach((name) => this.source(name).setData(collection([])))
  }

  selectRoute(routeId: string): void {
    if (routeId === this.routeId) return
    this.routeId = routeId
    if (this.destroyed || !this.layersAdded || !this.plan) return // setPlan() shows it later
    this.popup.remove()
    this.showRoute(routeId)
  }

  /** Shows the forecast, and where the truck would be, `hour` hours after the departure. The truck takes `glideMs` to get there. */
  setHour(hour: number, glideMs = GLIDE_MS): void {
    if (this.destroyed || !this.timeline || hour === this.hour) return
    const cells = this.timeline.changedCells(this.hour, hour)
    this.hour = hour
    this.paintCells(cells)
    if (cells.length) this.drawTowers()
    this.glideTruck(animationMs(glideMs))
    this.cellTip.remove() // it showed the previous hour
  }

  focusCheckpoint(routeId: string, index: number): void {
    const route = this.plan?.routes.find((r) => r.id === routeId)
    const checkpoint = route?.checkpoints[index]
    if (!route || !checkpoint) return
    this.stopRide()
    this.selectRoute(routeId)
    this.showPlace([checkpoint.lon, checkpoint.lat], 7.5, this.checkpointInfo(route.label, checkpoint))
  }

  /** A truck stop, close enough to see its exit. */
  focusStop(routeId: string, stop: StopOnRoute): void {
    const route = this.plan?.routes.find((r) => r.id === routeId)
    if (this.destroyed || !this.layersAdded || !route) return
    this.stopRide()
    this.selectRoute(routeId)
    this.showPlace([stop.lon, stop.lat], 12, stopInfo(route.label, stop))
    this.stopDot.setLngLat([stop.lon, stop.lat]).addTo(this.map)
  }

  private showPlace(center: [number, number], minZoom: number, info: HTMLElement): void {
    this.map.easeTo({
      center,
      zoom: Math.max(this.map.getZoom(), minZoom),
      duration: animationMs(600),
      offset: isLargeScreen() ? [this.panelWidth / 2, this.panelWidth && -60] : [0, 70], // on phones the popup stays clear of the buttons
    })
    this.popup.setLngLat(center).setDOMContent(info).addTo(this.map)
  }

  /** Undoes any dragging and zooming. Without a plan it goes back to the whole country. */
  private showWholeTrip(): void {
    this.stopRide()
    this.popup.remove()
    if (this.plan) this.fitToRoutes(this.plan)
  }

  /** Where the map was before the first trip. */
  showCountry(): void {
    if (this.destroyed) return
    this.moved = false
    this.map.fitBounds(US_BOUNDS, { padding: usRoom(this.panelWidth), pitch: 0, bearing: 0, duration: animationMs(700) })
  }

  destroy(): void {
    this.destroyed = true
    clearTimeout(this.styleTimer)
    clearTimeout(this.resizeTimer)
    cancelAnimationFrame(this.frame)
    cancelAnimationFrame(this.rideFrame)
    this.map.remove()
  }

  /** Tilts the map, and the squares above Low stand up as towers. */
  setTilt(tilted: boolean): void {
    if (this.destroyed || tilted === this.tilted) return
    this.tilted = tilted
    if (!this.layersAdded) return
    this.stopRide()
    this.showSolids()
    if (this.plan) this.fitToRoutes(this.plan)
  }

  /** The camera drives behind the truck until `stopRide()`, or until the driver moves the map. */
  startRide(onEnd: () => void): void {
    if (this.destroyed || !this.pose) return
    this.popup.remove()
    this.cellTip.remove()
    this.onRideEnd = onEnd
    this.map.getContainer().classList.add('riding') // the name tags would cover the truck
    this.showSolids()
    this.map.stop()
    if (isLargeScreen()) this.map.setPadding({ top: 0, left: this.panelWidth, right: 0, bottom: this.panelsHidden ? 0 : 150 }) // clear of the two panels
    let before = performance.now()
    const follow = (now: number) => {
      const { map, pose } = this
      if (!this.onRideEnd || !pose) return
      const share = animationMs(1) ? 1 - Math.exp((before - now) / RIDE_LAG_MS) : 1
      before = now
      const towards = (from: number, to: number) => from + (to - from) * share
      const { lng, lat } = map.getCenter()
      const turn = ((pose.heading - map.getBearing() + 540) % 360) - 180 // the short way round
      map.jumpTo({
        center: [towards(lng, pose.position[0]), towards(lat, pose.position[1])],
        zoom: towards(map.getZoom(), RIDE.zoom),
        pitch: towards(map.getPitch(), RIDE.pitch),
        bearing: map.getBearing() + turn * share,
      })
      this.rideFrame = requestAnimationFrame(follow)
    }
    this.rideFrame = requestAnimationFrame(follow)
  }

  /** Ends the ride and shows the whole trip again, or stays where the driver moved the map to. */
  stopRide(stay = false): void {
    const onEnd = this.onRideEnd
    if (!onEnd) return
    this.onRideEnd = null
    cancelAnimationFrame(this.rideFrame)
    this.map.setPadding({ top: 0, left: 0, right: 0, bottom: 0 })
    this.showSolids()
    this.map.getContainer().classList.remove('riding')
    // after the driver's own movement, which would cancel this one
    if (stay)
      this.map.once(
        'moveend',
        () => !this.onRideEnd && this.map.easeTo({ pitch: this.tilted ? TILT : 0, bearing: 0, duration: animationMs(400) }),
      )
    else if (this.plan) this.fitToRoutes(this.plan)
    onEnd()
  }

  private get is3D(): boolean {
    return this.tilted || this.onRideEnd !== null
  }

  /** Swaps the flat truck and squares for the standing ones, or back. */
  private showSolids(): void {
    const visibility = this.is3D ? 'visible' : 'none'
    this.map.setLayoutProperty('towers', 'visibility', visibility)
    this.map.setLayoutProperty('truck-solid', 'visibility', visibility)
    this.truck.getElement().style.visibility = this.is3D ? 'hidden' : ''
    this.drawTowers()
    this.drawTruck()
  }

  /** Only the squares above Low stand up. As high as they are wide, so they look the same on a short and on a long trip. */
  private drawTowers(): void {
    const { plan, timeline } = this
    if (!this.is3D || !plan?.heatmap || !timeline) return
    const step = plan.heatmap.cell_degrees * 111_000 * TOWER_SHARE
    const opened = new Set(this.squaresAroundTruck())
    this.opened = [...opened].join()
    const risky = cellSquares(plan).features.flatMap((square, cell) => {
      const level = timeline.get(cell, this.hour)
      return level > 0 && !opened.has(cell) ? [{ ...square, properties: { level, top: level * step } }] : []
    })
    this.source('towers').setData(collection(risky))
  }

  private squaresAroundTruck(): number[] {
    const { plan, pose } = this
    if (!plan?.heatmap || !pose) return []
    const { cells, cell_degrees } = plan.heatmap
    const [lon, lat] = pose.position
    return cells.flatMap((cell, i) => (Math.hypot(cell.lon - lon, cell.lat - lat) < OPENING * cell_degrees ? [i] : []))
  }

  /** The truck keeps its size on screen, so in metres it shrinks when the map comes closer. */
  private drawTruck(): void {
    if (!this.is3D || !this.pose) return
    const { position, heading, risk } = this.pose
    if (this.squaresAroundTruck().join() !== this.opened) this.drawTowers()
    const zoom = this.map.getZoom()
    const { from, small, to, big } = TRUCK_PX
    const pixels = small + (big - small) * Math.min(1, Math.max(0, (zoom - from) / (to - from)))
    const metresPerPixel = (78_271.5 * Math.cos((position[1] * Math.PI) / 180)) / 2 ** zoom
    this.source('truck').setData(collection(truckModel(position, heading, pixels * metresPerPixel, RISK_BY_KEY[risk].color)))
  }

  private source(name: string): GeoJSONSource {
    return this.map.getSource(name) as GeoJSONSource
  }

  /** A grey map, with a trace of blue in the water. Any colour on it is the weather or a route. */
  private tintMap(): void {
    for (const [layer, color] of Object.entries(MAP_TINTS)) {
      const type = this.map.getLayer(layer)?.type
      if (type) this.map.setPaintProperty(layer, `${type}-color` as 'fill-color', color)
    }
    for (const { id, type } of this.map.getStyle().layers) {
      if (type === 'symbol' && id.startsWith('water')) this.map.setPaintProperty(id, 'text-color', '#7d8791')
    }
  }

  /** The routes and the weather stay as they are, only the map under them changes. */
  setMode(mode: MapMode): void {
    this.mode = mode
    if (!this.destroyed && this.layersAdded) this.paintMode()
  }

  private paintMode(): void {
    const { map, mode } = this
    map.setLayoutProperty('photo', 'visibility', mode === 'satellite' ? 'visible' : 'none')
    // On a dark map the pale squares of Low would be the brightest thing, so they step back behind the risky ones.
    const isLow = ['==', ['coalesce', ['feature-state', 'level'], UNKNOWN], 0]
    map.setPaintProperty(
      'cells',
      'fill-opacity',
      mode === 'map' ? CELL_OPACITY : expr(['case', isLow, mode === 'dark' ? 0.32 : 0.25, mode === 'dark' ? 0.85 : 0.75]),
    )
    // The pale green would turn grey on the dark land and the purple would sink into it.
    map.setPaintProperty(
      'cells',
      'fill-color',
      colorByLevel(['coalesce', ['feature-state', 'level'], UNKNOWN], (risk) => (mode === 'dark' ? risk.dark : risk.heat)),
    )
    for (const dots of ['dots', 'dots-other']) {
      map.setPaintProperty(
        dots,
        'circle-color',
        colorByLevel(['get', 'level'], (risk) => (mode === 'dark' ? risk.dark : risk.color)),
      )
    }
    map.setPaintProperty(
      'towers',
      'fill-extrusion-color',
      colorByLevel(['get', 'level'], (risk) => (mode === 'dark' ? risk.dark : risk.heat)),
    )
    if (this.routeId) this.showRoute(this.routeId)
    // On the dark map the routes are the bright thing, so what lies around and on them is dark.
    map.setPaintProperty('route-line', 'line-color', ['get', mode === 'dark' ? 'dark' : 'light'])
    map.setPaintProperty('route-casing', 'line-color', mode === 'dark' ? '#111113' : '#ffffff')
    map.setPaintProperty('driven', 'line-color', mode === 'dark' ? '#111113' : '#ffffff')
    map.setPaintProperty('cell-edges', 'line-opacity', mode === 'map' ? CELL_EDGE_OPACITY : 0.18)
    for (const [layer, colors] of this.baseColors) {
      const isLabel = map.getLayer(layer)?.type === 'symbol'
      const dark = DARK_TINTS.find(([name]) => name.test(layer))![1]
      for (const { property, value } of colors) {
        const other = isLabel ? (property === 'text-color' ? '#ffffff' : 'rgba(17, 17, 19, 0.95)') : dark
        // Under the photos the colours of the land don't matter, only those of the names.
        map.setPaintProperty(
          layer,
          property as 'text-color',
          (mode === 'map' || (mode === 'satellite' && !isLabel) ? value : other) as string,
        )
      }
    }
  }

  /** The style arrives in light colours and MapLibre fades to the dark ones. Until then the placeholder under the map shows. */
  private reveal(): void {
    if (!this.destroyed) this.map.getCanvas().style.opacity = '1'
  }

  private rememberColors(): void {
    for (const { id, type } of this.map.getStyle().layers) {
      const properties = type === 'symbol' ? ['text-color', 'text-halo-color'] : [`${type}-color`]
      const colors = properties.map((property) => ({ property, value: this.map.getPaintProperty(id, property as 'text-color') }))
      this.baseColors.set(id, colors)
    }
  }

  private addLayers(): void {
    const map = this.map
    this.rememberColors()
    SOURCES.forEach((name) => map.addSource(name, { type: 'geojson', data: collection([]) }))

    // The weather goes under the first label layer, so place names stay readable.
    const firstLabel = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
    map.addSource('photo', { type: 'raster', tiles: [PHOTO_TILES], tileSize: 256, maxzoom: PHOTO_MAX_ZOOM, attribution: PHOTO_CREDIT })
    map.addLayer({ id: 'photo', type: 'raster', source: 'photo', layout: { visibility: 'none' } }, firstLabel)
    map.addLayer(
      {
        id: 'cells',
        type: 'fill',
        source: 'heatmap',
        paint: {
          'fill-color': colorByLevel(['coalesce', ['feature-state', 'level'], UNKNOWN], (risk) => risk.heat),
          'fill-opacity': CELL_OPACITY,
        },
      },
      firstLabel,
    )
    map.addLayer(
      {
        id: 'cell-edges',
        type: 'line',
        source: 'heatmap',
        paint: { 'line-color': '#ffffff', 'line-opacity': CELL_EDGE_OPACITY, 'line-width': 1 },
      },
      firstLabel,
    )

    const round = { 'line-cap': 'round', 'line-join': 'round' } as const
    map.addLayer({ id: 'route-casing', type: 'line', source: 'routes', layout: round, paint: { 'line-color': '#ffffff' } })
    map.addLayer({ id: 'route-line', type: 'line', source: 'routes', layout: round, paint: { 'line-color': ['get', 'light'] } })

    // The road behind the truck gets a white lane line.
    map.addLayer({ id: 'driven', type: 'line', source: 'driven', layout: round, paint: { 'line-color': '#ffffff', 'line-width': 2.5 } })

    const solid = { type: 'fill-extrusion', layout: { visibility: 'none' } } as const
    map.addLayer({
      ...solid,
      id: 'towers',
      source: 'towers',
      paint: {
        'fill-extrusion-color': colorByLevel(['get', 'level'], (risk) => risk.heat),
        'fill-extrusion-height': ['get', 'top'],
        'fill-extrusion-opacity': 0.66,
      },
    })

    // Small dots on the other routes, bigger lettered ones on the selected route.
    const dotColor = colorByLevel(['get', 'level'], (risk) => risk.color)
    map.addLayer({
      id: 'dots-other',
      type: 'circle',
      source: 'checkpoints',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2.5, 7, 4],
        'circle-color': dotColor,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1,
      },
    })
    map.addLayer({
      id: 'dots',
      type: 'circle',
      source: 'checkpoints',
      paint: {
        // Low dots are smaller on a zoomed-out map, so they don't hide the road or the risky ones.
        'circle-radius': expr([
          'interpolate',
          ['linear'],
          ['zoom'],
          3,
          byRisk(2, 4),
          5,
          byRisk(3.5, 8),
          7,
          byRisk(5, 10),
          10,
          byRisk(7, 12),
        ]),
        'circle-color': dotColor,
        'circle-stroke-color': expr(byRisk('#ffffff', '#111113')),
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 5, 1.5, 7, 2],
      },
    })
    // The letters need a font from the map service. With their own source, a slow font can't hold back the dots.
    map.addLayer({
      id: 'dot-letters',
      type: 'symbol',
      source: 'letters',
      minzoom: 5.5,
      layout: {
        'text-field': ['get', 'glyph'],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 5.5, 9, 8, 12],
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: { 'text-color': colorByLevel(['get', 'level'], (risk) => risk.ink) },
    })

    map.addLayer({
      ...solid,
      id: 'truck-solid',
      source: 'truck',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-height': ['get', 'top'],
      },
    })

    this.layersAdded = true
    this.addEvents()
  }

  private addEvents(): void {
    const { map, callbacks } = this
    for (const layer of ['route-line', 'dots', 'dots-other']) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''))
    }
    map.on('zoom', () => this.drawTruck())
    // The camera belongs to the driver again as soon as they move the map.
    map.on('dragstart', () => this.stopRide(true))
    map.on('wheel', () => this.stopRide(true))
    map.on('mousemove', 'cells', (e) => this.showCellTip(e.lngLat, Number(e.features?.[0]?.id)))
    map.on('mouseleave', 'cells', () => this.cellTip.remove())

    // A checkpoint wins over the route line under it, and a line over the weather. The dots of the other
    // routes need an exact click, or it would be hard to hit the line between them.
    map.on('click', ({ point: { x, y }, lngLat }) => {
      const near = (layer: string, slop: number) =>
        map.queryRenderedFeatures(
          [
            [x - slop, y - slop],
            [x + slop, y + slop],
          ],
          { layers: [layer] },
        )[0]
      const checkpoint = near('dots', TAP_SLOP_PX) ?? near('dots-other', 1)
      const route = near('route-line', TAP_SLOP_PX)
      const cell = map.queryRenderedFeatures([x, y], { layers: ['cells'] })[0]
      if (checkpoint) callbacks.onCheckpointClick(checkpoint.properties.routeId, checkpoint.properties.index)
      else if (route) callbacks.onRouteClick(route.properties.id)
      else if (cell)
        this.showCellTip(lngLat, Number(cell.id)) // touch screens have no hover
      else this.cellTip.remove()
    })
  }

  /** Repaints these cells, or all of them. */
  private paintCells(cells?: number[]): void {
    const { timeline } = this
    if (!timeline) return
    for (const cell of cells ?? Array.from({ length: timeline.cellCount }, (_, i) => i)) {
      this.map.setFeatureState({ source: 'heatmap', id: cell }, { level: timeline.get(cell, this.hour) })
    }
  }

  private showCellTip(position: LngLatLike, cell: number): void {
    const heatmap = this.plan?.heatmap
    if (!this.plan || !this.timeline || !heatmap?.cells[cell]) return
    const risk = RISK_LEVELS[this.timeline.get(cell, this.hour)]
    const cause = CAUSES[heatmap.cells[cell].cause[this.hour]]
    const content = element('div', '')
    content.append(
      element('strong', '', risk ? `${risk.label} risk${cause ? ` from ${cause}` : ''}` : 'No forecast for this hour'),
      element('div', '', formatSliderTime(this.plan.departure_utc, this.hour, this.plan.origin.timezone)),
    )
    this.cellTip.setLngLat(position).setDOMContent(content).addTo(this.map)
  }

  /** Makes one route stand out and puts the truck on it. */
  private showRoute(routeId: string): void {
    this.routeId = routeId
    const selected = (property: string, yes: number, no: number) => expr(['case', ['==', ['get', property], routeId], yes, no])
    this.map.setPaintProperty('route-line', 'line-width', selected('id', 6, 3.5))
    this.map.setPaintProperty('route-line', 'line-opacity', selected('id', 1, this.mode === 'dark' ? 0.9 : 0.6))
    this.map.setPaintProperty('route-casing', 'line-width', selected('id', 10, 6))
    this.map.setPaintProperty('route-casing', 'line-opacity', selected('id', 0.95, 0.6))
    this.map.setFilter('dots', ['==', ['get', 'routeId'], routeId])
    // Low needs no letter, so the risky checkpoints stand out
    this.map.setFilter('dot-letters', ['all', ['==', ['get', 'routeId'], routeId], ['>', ['get', 'level'], 0]])
    this.map.setFilter('dots-other', ['!=', ['get', 'routeId'], routeId])
    this.moveTruck()
  }

  private moveTruck(): void {
    const route = this.plan?.routes.find((r) => r.id === this.routeId)
    if (!this.plan?.heatmap || !route) return
    this.pose = truckPose(route, this.plan.departure_utc, this.truckHour)
    const { position, heading, driven, risk } = this.pose
    this.truck.setLngLat(position).setRotation(heading)
    this.truck.getElement().style.setProperty('--risk', RISK_BY_KEY[risk].color)
    this.drawTruck()
    this.source('driven').setData(feature({ type: 'LineString', coordinates: driven }, {}))
  }

  /** Drives the truck along the road to the hour of the slider, instead of letting it jump there. */
  private glideTruck(ms: number): void {
    cancelAnimationFrame(this.frame)
    const from = this.truckHour
    let start = 0
    const step = (now: number) => {
      start ||= now
      const share = ms ? Math.min((now - start) / ms, 1) : 1
      this.truckHour = from + (this.hour - from) * share
      this.moveTruck()
      if (share < 1) this.frame = requestAnimationFrame(step)
    }
    this.frame = requestAnimationFrame(step)
  }

  private placeLabels(plan: Plan): void {
    this.labels.forEach((label) => label.remove())
    const place = (el: HTMLElement, position: LngLatLike) =>
      new Marker({ element: el, anchor: 'bottom', offset: [0, -14] }).setLngLat(position).addTo(this.map)
    const tag = (route: Route) => {
      const el = element('button', 'route-tag')
      const letter = element('b', '', route.id)
      letter.style.background = routeColor(plan, route.id)
      el.append(letter, route.duration_label)
      el.ariaLabel = `Select ${route.label}, ${route.duration_label}`
      el.addEventListener('click', (e) => {
        e.stopPropagation() // not a click on the map under it
        this.callbacks.onRouteClick(route.id)
      })
      return el
    }
    this.labels = [
      ...plan.routes.map((route) => place(tag(route), tagPosition(route, plan.routes))),
      place(element('div', 'end-pin', 'Start'), [plan.origin.lon, plan.origin.lat]),
      place(element('div', 'end-pin', 'End'), [plan.destination.lon, plan.destination.lat]),
    ]
  }

  /** How much of the left side the panel covers now. */
  private get panelWidth(): number {
    return isLargeScreen() && !this.panelsHidden ? PANEL_WIDTH : 0
  }

  /** Only the map: without the panels the trip gets their space too. */
  hidePanels(hidden: boolean): void {
    if (this.destroyed || hidden === this.panelsHidden) return
    this.panelsHidden = hidden
    if (!this.plan || this.onRideEnd) return // the ride has its own camera
    this.fitToRoutes(this.plan)
  }

  /** The space that the panels and the name tags leave. The lower panel is measured, because its height depends on the screen. */
  private room(): { top: number; left: number; right: number; bottom: number } {
    if (!isLargeScreen()) return { top: 80, left: 60, right: 70, bottom: 40 }
    if (this.panelsHidden) return { top: 80, left: 80, right: 90, bottom: 60 }
    const { height } = this.map.getContainer().getBoundingClientRect()
    const panel = document.querySelector('section[aria-label="Forecast map"]')?.getBoundingClientRect().height ?? 190
    const top = height < 640 ? 64 : 80
    return { top, left: PANEL_WIDTH + 60, right: 80, bottom: Math.min(panel + 44, height - top - 80) }
  }

  private fitToRoutes(plan: Plan): void {
    this.moved = false
    const bounds = new LngLatBounds()
    plan.routes.forEach((route) => route.line.forEach((point) => bounds.extend(point)))
    this.map.fitBounds(bounds, {
      padding: this.room(),
      maxZoom: 11,
      pitch: this.tilted ? TILT : 0,
      bearing: 0,
      duration: animationMs(900),
    })
  }

  private checkpointInfo(routeLabel: string, c: Checkpoint): HTMLElement {
    const { label, glyph, color, ink } = RISK_BY_KEY[c.risk]
    const badge = element('span', 'risk-badge', `${glyph}  ${label}`)
    badge.style.background = color
    badge.style.color = ink
    const info = element('div', 'checkpoint-info')
    info.append(
      element('strong', '', `${routeLabel}, mile ${Math.round(c.mile)}`),
      element('div', '', `Arrives ${formatTime(c.eta_utc, this.plan!.origin.timezone)}`),
      badge,
      element('div', '', formatWind(c.wind_mph, c.gust_mph)),
      element('div', '', `Rain ${c.rain_in_hr} in/hr, snow ${c.snow_in_hr} in/hr`),
      element('div', 'reason', `${c.reason}.`),
    )
    return info
  }
}

function stopInfo(routeLabel: string, { name, town, mile, lat, lon }: StopOnRoute): HTMLElement {
  const link = element('a', 'directions', 'Directions in Google Maps') as HTMLAnchorElement
  link.href = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`
  link.target = '_blank'
  link.rel = 'noreferrer'
  const info = element('div', 'checkpoint-info')
  info.append(element('strong', '', name), element('div', '', town), element('div', '', `${routeLabel}, mile ${Math.round(mile)}`), link)
  return info
}

function cellSquares({ heatmap }: Plan) {
  if (!heatmap) return collection([])
  const half = heatmap.cell_degrees / 2
  return collection(
    heatmap.cells.map(({ lat, lon }, i) => {
      const [west, east, south, north] = [lon - half, lon + half, lat - half, lat + half]
      const ring = [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ]
      return feature({ type: 'Polygon', coordinates: [ring] }, {}, i) // the id is what setFeatureState() uses
    }),
  )
}

function routeLines(plan: Plan) {
  return collection(
    plan.routes.map((route) => feature({ type: 'LineString', coordinates: route.line }, { id: route.id, ...routeShades(plan, route.id) })),
  )
}

function checkpointDots({ routes }: Plan) {
  return collection(
    routes.flatMap((route) =>
      route.checkpoints.map((c, index) => {
        const { level, glyph } = RISK_BY_KEY[c.risk]
        return feature({ type: 'Point', coordinates: [c.lon, c.lat] }, { routeId: route.id, index, level, glyph })
      }),
    ),
  )
}
