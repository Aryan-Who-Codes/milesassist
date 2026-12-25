import { type RefObject, useEffect } from 'react'

/**
 * Tells the CSS where a scrolling panel hides something, so that it only fades there (see .fade-below in index.css):
 * `data-more` when the panel goes on below its edge, `data-covered` when a part of the form lies behind its button, `data-past` when the answer
 * has left at the top.
 */
export function useMoreBelow(panelRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const update = () => {
      const { top, bottom } = panel.getBoundingClientRect()
      const form = panel.querySelector('form')?.getBoundingClientRect()
      panel.toggleAttribute('data-more', panel.scrollHeight - panel.scrollTop - panel.clientHeight > 8)
      panel.toggleAttribute('data-covered', Boolean(form?.height) && form!.bottom > bottom)
      const answer = panel.querySelector('.answer')?.getBoundingClientRect()
      panel.toggleAttribute('data-past', Boolean(answer) && answer!.bottom < top + 60)
      panel.toggleAttribute('data-scrolled', panel.scrollTop > 4)
    }
    update()
    panel.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    // The content also grows without a scroll, for example when the truck opens.
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    for (const child of panel.children) resize?.observe(child)
    return () => {
      panel.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      resize?.disconnect()
    }
  }, [panelRef])
}
