import type { ReactNode } from 'react'

export const inputClass = (invalid: boolean) =>
  `min-h-11 rounded-md border bg-white pt-0.5 text-base ${invalid ? 'border-red-600' : 'border-slate-500'}`

interface Props {
  id: string
  label: ReactNode
  help: ReactNode
  error?: string
  action?: ReactNode // on the right, next to the label
  children: ReactNode // the input, with id={id} and aria-describedby={`${id}-help`}
}

/** A label, an input, and one line below it: the error, or the help text when there is none. */
export function Field({ id, label, help, error, action, children }: Props) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-semibold text-ink">
          {label}
        </label>
        {action}
      </div>
      {children}
      {(error || help) && (
        <p
          id={`${id}-help`}
          role={error ? 'alert' : undefined}
          className={`mt-2 text-sm leading-snug ${error ? 'font-medium text-red-700' : 'text-slate-600'}`}
        >
          {error ?? help}
        </p>
      )}
    </div>
  )
}
