import { Component, type ReactNode } from 'react'

/** The map needs WebGL, and some browsers have it turned off. Without this, the map's error would empty the whole page. */
export class MapBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div
        role="status"
        className="grid h-full place-items-center border-slate-200 bg-slate-100 p-6 text-center text-sm text-slate-700 lg:border-l"
      >
        <div className="max-w-sm">
          <strong className="text-base text-slate-900">The map could not start.</strong>
          <p className="mt-1">
            Reload the page, or turn on graphics acceleration (WebGL) in your browser. The routes and the checkpoints work without the map.
          </p>
        </div>
      </div>
    )
  }
}
