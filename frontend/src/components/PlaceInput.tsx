import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import type { Place } from '../api/types'
import { MIN_SEARCH_CHARS, usePlaceSearch } from '../hooks/usePlaceSearch'
import { Field, inputClass } from './Field'
import { Icon } from './Icon'
import { SuggestionsSkeleton } from './Skeletons'

interface Props {
  label: string
  value: Place | null
  onChange: (place: Place | null) => void
  error?: string
  action?: ReactNode
  end?: boolean // the last stop gets a pin
}

/** The driver has to pick a suggestion, because a route needs coordinates and not just a name. */
export function PlaceInput({ label, value, onChange, error, action, end }: Props) {
  const id = useId()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const { places, error: searchError, isSearching } = usePlaceSearch(text, !value)
  const shown = value ? value.title : text
  const showList = open && !value && text.trim().length >= MIN_SEARCH_CHARS

  useEffect(() => {
    const close = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  function type(next: string) {
    setText(next)
    setHighlight(0)
    setOpen(true)
    if (value) onChange(null) // the text no longer matches the chosen place
  }

  function choose(place: Place) {
    onChange(place)
    setOpen(false)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') setOpen(false)
    if (value || !text.trim()) return
    if (e.key === 'Enter') {
      e.preventDefault() // a half-typed search must not submit the form
      if (open && places[highlight]) choose(places[highlight])
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      if (!open) setOpen(true)
      else if (places.length) setHighlight((highlight + step + places.length) % places.length)
    }
  }

  return (
    <div ref={rootRef}>
      <Field
        id={id}
        label={label}
        help={!value && text.trim() && `Type at least ${MIN_SEARCH_CHARS} characters, then pick a suggestion.`}
        error={error}
        action={action}
      >
        <div className="relative">
          <input
            id={id}
            type="text"
            role="combobox"
            aria-expanded={showList}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-help`}
            aria-activedescendant={showList && places.length ? `${id}-option-${highlight}` : undefined}
            autoComplete="off"
            maxLength={120} // same as MAX_QUERY_LENGTH in backend/trips/services/geocoding.py
            placeholder="City, address or ZIP code"
            value={shown}
            onChange={(e) => type(e.target.value)}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={`w-full pr-10 pl-10 ${inputClass(Boolean(error))}`}
          />
          <Icon
            name={end ? 'pin' : 'start'}
            className="pointer-events-none absolute top-1/2 left-3 h-[18px] w-[18px] -translate-y-1/2 text-ink"
          />
          {value && <Icon name="check" className="pointer-events-none absolute top-3 right-3 h-5 w-5 text-emerald-700" />}

          {showList && (
            <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-md border border-slate-300 bg-white text-sm shadow-lg">
              <ul id={`${id}-list`} role="listbox" aria-label={`${label} suggestions`} className="max-h-60 overflow-auto">
                {places.map((place, i) => (
                  <li
                    key={`${place.lat},${place.lon}`}
                    id={`${id}-option-${i}`}
                    role="option"
                    aria-selected={i === highlight}
                    onPointerDown={(e) => e.preventDefault()} // keep the focus in the input
                    onClick={() => choose(place)}
                    onMouseEnter={() => setHighlight(i)}
                    className={`flex min-h-11 cursor-pointer items-center px-3 ${i === highlight ? 'bg-slate-100 text-ink' : 'text-slate-800'}`}
                  >
                    {place.title}
                  </li>
                ))}
              </ul>
              {isSearching ? (
                <>
                  <p role="status" className="sr-only">
                    Searching…
                  </p>
                  {!places.length && <SuggestionsSkeleton />}
                </>
              ) : searchError ? (
                <p role="alert" className="px-3 py-2.5 text-red-700">
                  {searchError.message}
                </p>
              ) : places.length ? (
                // TomTom can't search as you type ("Chica" finds Chico), so say what to do
                <p className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[13px] text-slate-700">
                  Not here? Type the full city and state, like “Chicago, IL”.
                </p>
              ) : (
                <p role="status" className="px-3 py-2.5 text-slate-700">
                  No US places match “{text.trim()}”. Try the full city and state, like “Dallas, TX”, or a ZIP code.
                </p>
              )}
            </div>
          )}
        </div>
      </Field>
    </div>
  )
}
