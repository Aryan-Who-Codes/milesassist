import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import type { Place } from '../api/types'
import { MIN_SEARCH_CHARS, usePlaceSearch } from '../hooks/usePlaceSearch'
import { SuggestionsSkeleton } from './Skeletons'

interface Props {
  label: string
  value: Place | null
  onChange: (place: Place | null) => void
  error?: string
  end?: boolean // the last stop gets a pin
}

/** The driver has to pick a suggestion, because a route needs coordinates and not just a name. */
export function PlaceInput({ label, value, onChange, error, end }: Props) {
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
    <div ref={rootRef} className="relative">
      {/* half of the road between the two stops, as tall as this row, also when an error makes it taller */}
      <span
        aria-hidden="true"
        className={`absolute left-[23px] w-0.5 bg-ink ${end ? 'top-0 h-6 short:h-5' : 'top-[34px] short:top-[30px] -bottom-px'}`}
      />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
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
          placeholder={end ? 'Drop-off city, address or ZIP' : 'Pickup city, address or ZIP'}
          value={shown}
          title={value?.title}
          onChange={(e) => type(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-14 short:h-12 w-full rounded-2xl bg-transparent pr-14 pl-11 text-base font-medium text-ellipsis outline-none placeholder:font-normal placeholder:text-slate-600"
        />
        {/* a ring for the start and a square for the end; TripForm draws the road between them */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 left-4.5 h-3 w-3 -translate-y-1/2 ${end ? 'rounded-[2px]' : 'rounded-full border-[3.5px]'} ${error ? (end ? 'bg-red-600' : 'border-red-600') : end ? 'bg-ink' : 'border-ink'}`}
        />

        {/* over the rest like the suggestions, so nothing moves while typing */}
        {open && !value && !error && text.trim() && !showList && (
          <p
            id={`${id}-help`}
            className="absolute z-30 mt-0.5 w-full rounded-xl border border-slate-200 bg-white py-3 pr-3 pl-11 text-[13px] leading-snug text-slate-600 shadow-xl"
          >
            Type at least {MIN_SEARCH_CHARS} characters, then pick a suggestion.
          </p>
        )}
        {showList && (
          <div className="absolute z-30 mt-0.5 w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-sm shadow-xl">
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
                  className={`flex min-h-11 cursor-pointer items-center py-2 pr-3 pl-11 leading-snug wrap-anywhere ${i === highlight ? 'bg-slate-100 text-ink' : 'text-slate-800'}`}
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
      {error && (
        <p id={`${id}-help`} role="alert" className="px-4 pb-3 pl-11 text-[13px] leading-snug font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
