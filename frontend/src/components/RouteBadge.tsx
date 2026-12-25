/** The route's letter on its map colour, so the list and the map read as one. */
export function RouteBadge({ id, color }: { id: string; color: string }) {
  return (
    <span
      aria-hidden="true"
      className="route-badge grid shrink-0 place-items-center font-extrabold text-on-route h-12 w-12 rounded-xl pt-1 text-2xl"
      style={{ background: color }}
    >
      {id}
    </span>
  )
}
