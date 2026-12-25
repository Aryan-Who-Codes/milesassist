import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { addDays, timesOn, weekday } from '../lib/clock'
import { formatDay, formatMonth, formatTimeOnly, formatTyped } from '../lib/format'
import { inputClass } from './Field'
import { Icon } from './Icon'

const DAYS_AHEAD = 13 // the forecast covers 16 days and has to reach past the trip
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

interface Props {
  id: string
  label: string
  value: string // "2026-12-26T08:00"
  onChange: (value: string) => void
  nowThere: string
  invalid: boolean
}

/** Only the days with a forecast, and only times that are still to come, so a wrong choice is hard to make. */
export function DateTimePicker({ id, label, value, onChange, nowThere, invalid }: Props) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState('') // the month on show, "2026-12"
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const today = nowThere.slice(0, 10)
  const last = addDays(today, DAYS_AHEAD)
  const [day, time] = [value.slice(0, 10), value.slice(11)]
  const firstDay = `${month || day.slice(0, 7)}-01`
  const [previous, next] = [addDays(firstDay, -1).slice(0, 7), addDays(firstDay, 31).slice(0, 7)]
  const days = Array.from({ length: 31 }, (_, i) => addDays(firstDay, i)).filter((date) => date.slice(0, 7) === firstDay.slice(0, 7))
  const isOpenDay = (date: string) => date >= today && date <= last && timesOn(date, nowThere).length > 0

  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    panel?.querySelector<HTMLElement>('[data-date][aria-pressed="true"], [data-date]:enabled')?.focus({ preventScroll: true })
    const close = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  // All of it in view, also when the next month has one more week.
  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open, month])

  // The chosen time in the middle of the list, also after another day was picked.
  useEffect(() => {
    const list = panelRef.current?.querySelector<HTMLElement>('[data-times]')
    const chosen = list?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (list && chosen) list.scrollTop = chosen.offsetTop - list.clientHeight / 2 + chosen.offsetHeight / 2
  }, [open, day])

  function toggle() {
    setMonth(day.slice(0, 7)) // always opens on the chosen day
    setOpen(!open)
  }

  function close() {
    setOpen(false)
    buttonRef.current?.focus()
  }

  function pickDay(date: string) {
    const times = timesOn(date, nowThere)
    onChange(`${date}T${`${date}T${time}` >= nowThere ? time : times[0]}`)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
    const from = (e.target as HTMLElement).dataset.date
    if (!from || !(e.key in ARROWS)) return
    e.preventDefault()
    const to = addDays(from, ARROWS[e.key])
    if (!isOpenDay(to)) return
    flushSync(() => setMonth(to.slice(0, 7))) // the day may be on the next page
    panelRef.current?.querySelector<HTMLElement>(`[data-date="${to}"]`)?.focus()
  }

  return (
    <div ref={rootRef} role="presentation" className="relative" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-label={`${label}, ${formatTyped(value)}`}
        aria-describedby={`${id}-help`}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-invalid={invalid || undefined}
        onClick={toggle}
        className={`flex w-full items-center gap-3 px-3.5 text-left ${inputClass(invalid)}`}
      >
        <Icon name="calendar" className="h-[18px] w-[18px]" />
        {formatTyped(value)}
        <Icon name="down" className={`ml-auto h-5 w-5 text-slate-600 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={`${label}: day and time`}
          tabIndex={-1}
          className="absolute inset-x-0 z-30 mt-2 scroll-mb-4 rounded-2xl bg-white shadow-[0_0_0_1px_var(--color-slate-200),0_12px_40px_rgb(0_0_0/0.18)]"
        >
          <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_6.75rem]">
            <div className="p-3.5">
              <div className="flex items-center justify-between">
                <MonthButton label="Previous month" disabled={previous < today.slice(0, 7)} onClick={() => setMonth(previous)} back />
                <p aria-live="polite" className="text-[15px] font-semibold tracking-[-0.02em]">
                  {formatMonth(firstDay)}
                </p>
                <MonthButton label="Next month" disabled={next > last.slice(0, 7)} onClick={() => setMonth(next)} />
              </div>
              <div className="mt-2 grid grid-cols-7 justify-items-center gap-y-0.5 text-center" role="group" aria-label="Day">
                {WEEKDAYS.map((name) => (
                  <span key={name} className="py-1.5 text-[11.5px] font-medium text-slate-600" aria-hidden="true">
                    {name}
                  </span>
                ))}
                {days.map((date, i) => (
                  <button
                    key={date}
                    type="button"
                    data-date={date}
                    disabled={!isOpenDay(date)}
                    aria-pressed={date === day}
                    aria-label={formatDay(date, true)}
                    onClick={() => pickDay(date)}
                    style={i ? undefined : { gridColumnStart: weekday(date) + 1 }}
                    className={`picker-option h-9 w-9 rounded-full text-sm tabular-nums enabled:font-medium disabled:text-slate-400 pointer-coarse:h-11 pointer-coarse:w-11 ${
                      date === day
                        ? 'bg-sign-go text-on-sign'
                        : date === today
                          ? 'inset-ring-[1.5px] inset-ring-go enabled:hover:bg-slate-100'
                          : 'enabled:hover:bg-slate-100'
                    }`}
                  >
                    {Number(date.slice(8))}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col border-t border-slate-200 p-3.5 sm:border-t-0 sm:border-l sm:px-2 sm:pb-0">
              <p className="text-[15px] font-semibold tracking-[-0.02em] sm:text-center sm:leading-8">Time</p>
              <div
                data-times
                role="group"
                aria-label="Time"
                className="relative time-list mt-2 grid h-[120px] pointer-coarse:h-[136px] grid-cols-4 content-start gap-1 overflow-y-auto pb-6 sm:h-0 sm:grow sm:grid-cols-1"
              >
                {timesOn(day, nowThere, value).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={option === time}
                    onClick={() => {
                      onChange(`${day}T${option}`)
                      close()
                    }}
                    className={`picker-option h-9 rounded-full text-[13px] font-medium whitespace-nowrap tabular-nums pointer-coarse:h-11 ${
                      option === time ? 'bg-sign-go text-on-sign' : 'hover:bg-slate-100'
                    }`}
                  >
                    {formatTimeOnly(`${day}T${option}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 py-3 pr-3 pl-4">
            <p className="text-xs leading-snug text-slate-600">
              You can pick {isOpenDay(today) ? 'today' : 'tomorrow'} to {formatDay(last)}. The weather forecast ends there.
            </p>
            <button
              type="button"
              onClick={close}
              className="h-9 shrink-0 rounded-full bg-ink px-5 text-sm font-semibold pointer-coarse:h-11 text-white hover:bg-ink-soft"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

interface MonthButtonProps {
  label: string
  disabled: boolean
  onClick: () => void
  back?: boolean
}

function MonthButton({ label, disabled, onClick, back }: MonthButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-8 w-8 place-items-center rounded-full enabled:hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 pointer-coarse:h-11 pointer-coarse:w-11"
    >
      <Icon name="down" className={`h-5 w-5 ${back ? 'rotate-90' : '-rotate-90'}`} />
    </button>
  )
}
