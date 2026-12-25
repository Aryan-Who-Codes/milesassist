/** The route's letter on its map colour, so the list and the map read as one. */
export function RouteBadge({ id, color }: { id: string; color: string }) {
  return (
    <span
      aria-hidden="true"
      className="route-badge grid shrink-0 place-items-center font-semibold text-on-route h-11 w-11 rounded-xl text-[1.35rem]"
      style={{ background: color }}
    >
      {id}
    </span>
  )
}
