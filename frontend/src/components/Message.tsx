import type { ReactNode } from 'react'
import type { IconName } from '../lib/icons'
import { Icon } from './Icon'

/**
 * How much a message matters. Everything the page tells a driver has one of these, and a colour never means two things:
 * - `error`: something didn't work
 * - `warning`: the driver has to do or check something
 * - `success`: a problem is over; it goes away by itself
 * - `info`: only good to know
 * - `busy`: wait, nothing to do
 */
export type Tone = 'error' | 'warning' | 'success' | 'info' | 'busy'

export const TONES: Record<Tone, { box: string; icon: IconName; iconColor: string }> = {
  error: { box: 'bg-red-50', icon: 'error', iconColor: 'text-red-700' },
  warning: { box: 'bg-warn-soft', icon: 'warning', iconColor: 'text-amber-800' },
  success: { box: 'bg-calm-soft', icon: 'check', iconColor: 'text-calm' },
  info: { box: 'bg-slate-100', icon: 'info', iconColor: 'text-slate-600' },
  busy: { box: 'bg-slate-100', icon: 'info', iconColor: '' },
}

export const Spinner = () => (
  <span className="h-[18px] w-[18px] shrink-0 animate-spin rounded-full border-[2.5px] border-slate-300 border-t-ink" aria-hidden="true" />
)

interface Props {
  tone: Tone
  icon?: IconName
  title: string
  children?: ReactNode // what it means, or what to do about it
  action?: { label: string; onClick: () => void }
}

export function Message({ tone, icon, title, children, action }: Props) {
  const { box, icon: usual, iconColor } = TONES[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-2xl px-4 py-3 text-ink ${box}`}>
      {tone === 'busy' ? <Spinner /> : <Icon name={icon ?? usual} className={`mt-px h-[18px] w-[18px] ${iconColor}`} />}
      <div className="min-w-0 flex-1">
        <h2 className="text-sm leading-snug font-semibold tracking-[-0.015em]">{title}</h2>
        {children && <p className="mt-0.5 text-[13px] leading-snug text-slate-700">{children}</p>}
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-2.5 min-h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white hover:bg-ink-soft pointer-coarse:min-h-11"
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  )
}
