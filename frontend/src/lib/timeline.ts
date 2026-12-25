// The heatmap's 0-48 h timeline in one flat array, so comparing two hours is cheap.
import type { Heatmap } from '../api/types'

export const UNKNOWN = -1

export class HeatmapTimeline {
  readonly cellCount: number
  private readonly levels: Int8Array
  private readonly steps: number // hours 0 to 48 are 49 steps

  constructor({ cells, hours }: Pick<Heatmap, 'cells' | 'hours'>) {
    this.cellCount = cells.length
    this.steps = hours + 1
    this.levels = new Int8Array(this.cellCount * this.steps)
    cells.forEach(({ risk }, cell) => {
      for (let hour = 0; hour < this.steps; hour++) {
        const level = Number.parseInt(risk[hour], 10) // NaN for '-'
        this.levels[cell * this.steps + hour] = level >= 0 ? level : UNKNOWN
      }
    })
  }

  /** Risk level 0 to 4, or UNKNOWN when there is no forecast. */
  get(cell: number, hour: number): number {
    return this.levels[cell * this.steps + hour]
  }

  /** The cells whose level differs between two hours. Only these need repainting. */
  changedCells(from: number, to: number): number[] {
    const changed: number[] = []
    for (let cell = 0; cell < this.cellCount; cell++) {
      if (this.get(cell, from) !== this.get(cell, to)) changed.push(cell)
    }
    return changed
  }
}

/** The worst level anywhere around the routes for each hour, or UNKNOWN when no square has a forecast. */
export function worstByHour({ hours, cells }: Pick<Heatmap, 'hours' | 'cells'>): number[] {
  return Array.from({ length: hours + 1 }, (_, hour) =>
    cells.reduce((worst, cell) => (cell.risk[hour] === '-' ? worst : Math.max(worst, Number(cell.risk[hour]))), UNKNOWN),
  )
}
