import { useEffect, useRef, useState } from 'react'
import { MAP_MODES, type MapMode } from '../lib/mapMode'
import { Icon } from './Icon'

/** The button next to the zoom buttons that changes how the map looks. */
export function MapModes({ mode, onPick }: { mode: MapMode; onPick: (mode: MapMode) => void }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const current = MAP_MODES.find(({ value }) => value === mode)!

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  function close() {
    setOpen(false)
    buttonRef.current?.focus()
  }

  return (
    <div
      ref={rootRef}
      role="presentation"
      className="absolute top-2.5 right-[52px] z-10 pointer-coarse:right-16"
      onKeyDown={(e) => e.key === 'Escape' && open && close()}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-label={`Map style: ${current.label}`}
        onClick={() => setOpen(!open)}
        className="on-map flex h-[31px] items-center gap-1.5 rounded bg-white px-2.5 text-sm font-bold shadow-[0_0_0_2px_rgb(0_0_0/0.1)] hover:bg-slate-100 pointer-coarse:h-11"
      >
        <Icon name={current.icon} className="h-[18px] w-[18px]" />
        <span className="pt-0.5">{current.label}</span>
        <Icon name="down" className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          role="group"
          aria-label="Map style"
          className="on-map absolute right-0 mt-1.5 w-40 rounded-lg bg-white p-1 shadow-lg ring-1 ring-black/10"
        >
          {MAP_MODES.map(({ value, label, icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === mode}
              onClick={() => {
                onPick(value)
                close()
              }}
              className={`flex h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[15px] pointer-coarse:h-11 ${
                value === mode ? 'bg-slate-100 font-bold' : 'font-medium hover:bg-slate-50'
              }`}
            >
              <Icon name={icon} className="h-5 w-5" />
              <span className="pt-0.5">{label}</span>
              {value === mode && <Icon name="check" className="ml-auto h-4 w-4 text-go" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
