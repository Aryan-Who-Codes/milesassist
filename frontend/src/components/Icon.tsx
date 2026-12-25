import { type IconName, ICONS } from '../lib/icons'

export function Icon({ name, className = 'h-4 w-4' }: { name: IconName; className?: string }) {
  const Glyph = ICONS[name]
  return <Glyph aria-hidden="true" className={`shrink-0 ${className}`} />
}
