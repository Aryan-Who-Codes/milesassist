import { Component, type ReactNode } from 'react'
import { Message } from './Message'

/** The map needs WebGL, and some browsers have it turned off. Without this, the map's error would empty the whole page. */
export class MapBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="grid h-full place-items-center bg-slate-200 p-6 lg:pl-[26.5rem]">
        <div className="max-w-sm">
          <Message tone="info" icon="map" title="The map could not start">
            Reload the page, or turn on graphics acceleration (WebGL) in your browser. The routes and the checkpoints work without the map.
          </Message>
        </div>
      </div>
    )
  }
}
