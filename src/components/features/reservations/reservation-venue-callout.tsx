import { cn } from "cn"

import { visitVenues } from "@/lib/site"

type ReservationVenueId = "restaurant" | "casa"
type ReservationVenuePhase = "intro" | "confirm"

const displayNames: Record<ReservationVenueId, string> = {
  restaurant: "Restaurant Più Pizzas",
  casa: "Casa PIÙ",
}

function venueProfile(id: ReservationVenueId) {
  const found = visitVenues.find((item) => item.id === id)
  if (!found) throw new Error(`Falta el local «${id}» en visitVenues.`)
  return found
}

function ReservationVenueCallout({
  venueId,
  phase: _phase,
  className,
}: {
  venueId: ReservationVenueId
  phase: ReservationVenuePhase
  className?: string
}) {
  const venue = venueProfile(venueId)
  const title = displayNames[venueId]

  return (
    <p
      role="status"
      data-reservation-venue={venueId}
      className={cn(
        "rounded-xl border border-status-good-solid/45 bg-status-good-soft px-3 py-2 text-sm leading-snug text-olive shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]",
        className
      )}
    >
      Estás reservando en <span className="font-semibold text-status-good">{title}</span>
      <span className="text-olive-muted"> · </span>
      <a
        href={venue.directionsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-olive underline decoration-status-good-solid/50 underline-offset-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-status-good-solid"
      >
        {venue.street}
      </a>
    </p>
  )
}

export { ReservationVenueCallout }
export type { ReservationVenueId, ReservationVenuePhase }