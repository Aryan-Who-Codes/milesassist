import { useEffect, useState } from 'react'

const SHOWN_MS = 4000

/** True for a moment after a problem has gone away, so the page can say so. */
export function useJustOver(problem: boolean): boolean {
  const [before, setBefore] = useState(problem)
  const [over, setOver] = useState(false)
  if (problem !== before) {
    setBefore(problem)
    setOver(!problem)
  }
  useEffect(() => {
    if (!over) return
    const timer = setTimeout(() => setOver(false), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [over])
  return over
}
