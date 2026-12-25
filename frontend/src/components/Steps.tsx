import { Fragment } from 'react'
import type { IconName } from '../lib/icons'
import { Icon } from './Icon'

export interface StepInfo<T> {
  value: T
  label: string
  hint: string
  icon: IconName
  done: boolean
}

interface Props<T> {
  steps: StepInfo<T>[]
  current: T
  onPick: (value: T) => void
}

/** Where the driver is in the form. Every step can be opened at any time, so a change doesn't need "Next" again. */
export function Steps<T extends number>({ steps, current, onPick }: Props<T>) {
  return (
    <div role="group" aria-label="Steps" className="flex items-center gap-3">
      {steps.map(({ value, label, hint, icon, done }, i) => {
        const isCurrent = value === current
        const checked = done && !isCurrent
        return (
          <Fragment key={value}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className={`min-w-3 flex-1 border-t-2 border-dashed transition-colors ${steps[i - 1].done ? 'border-go' : 'border-slate-400'}`}
              />
            )}
            <button
              type="button"
              aria-label={`${value}. ${label}: ${hint}${checked ? ' (done)' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
              onClick={() => onPick(value)}
              className="step flex min-h-12 items-center gap-2.5 text-left"
            >
              <span
                aria-hidden="true"
                className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 ${
                  isCurrent
                    ? 'border-go bg-sign-go text-on-sign'
                    : checked
                      ? 'border-go bg-white text-go'
                      : 'border-slate-400 bg-white text-slate-600'
                }`}
              >
                <Icon name={icon} className="h-5 w-5" />
                {checked && (
                  <span className="absolute -right-1.5 -bottom-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-sign-go text-on-sign ring-2 ring-white">
                    <Icon name="check" className="h-3 w-3 stroke-4" />
                  </span>
                )}
              </span>
              <span className={`pt-0.5 text-[15px] leading-tight font-bold ${isCurrent ? 'text-ink' : 'text-slate-600'}`}>
                {value}. {label}
                <span className="block text-[13px] font-medium whitespace-nowrap text-slate-600">{hint}</span>
              </span>
            </button>
          </Fragment>
        )
      })}
    </div>
  )
}
