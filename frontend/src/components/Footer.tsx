import type { ReactNode } from 'react'
import { Icon } from './Icon'

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      className="underline decoration-slate-400 underline-offset-2 hover:text-ink hover:decoration-current"
      href={href}
      target="_blank"
      rel="noreferrer"
    >
      {children}
    </a>
  )
}

function Credit({ what, children }: { what: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3">
      <dt>{what}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  )
}

/** The safety note first, then, folded away until there is a plan, who the data comes from, like the credits on a printed map. */
export function Footer({ open }: { open: boolean }) {
  return (
    <footer className="space-y-4 border-t border-slate-200 pt-4 text-[13px] leading-normal text-slate-600">
      <p className="flex gap-2.5 text-slate-800">
        <Icon name="warning" className="mt-px h-4 w-4" />
        Forecasts can change or be wrong, so check conditions before you drive. Arrival times assume you drive without stopping.
      </p>
      <details className="border-t border-slate-200 pt-4" open={open}>
        <summary className="cursor-pointer font-semibold text-ink pointer-coarse:py-2">Data, credits and privacy</summary>
        <dl className="mt-3 space-y-1.5">
          <Credit what="Weather data">
            <Link href="https://open-meteo.com/">Open-Meteo.com</Link> (CC BY 4.0)
          </Credit>
          <Credit what="Warnings">
            <Link href="https://www.weather.gov/">US National Weather Service</Link>
          </Credit>
          <Credit what="Routes and places">
            <Link href="https://www.tomtom.com/">TomTom</Link>, towns by <Link href="https://www.geonames.org/">GeoNames</Link> (CC BY 4.0)
          </Credit>
          <Credit what="Map">
            <Link href="https://openfreemap.org/">OpenFreeMap</Link>, © <Link href="https://www.openmaptiles.org/">OpenMapTiles</Link>, data
            © <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</Link>. Satellite photos by the{' '}
            <Link href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS</Link>
          </Credit>
          <Credit what="Your privacy">
            Your trip goes to TomTom for routes, and points on it to Open-Meteo and the National Weather Service for weather. We don't keep
            a record of it. Your truck's weight is saved in this browser only.
          </Credit>
        </dl>
      </details>
    </footer>
  )
}
