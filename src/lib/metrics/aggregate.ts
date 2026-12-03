import { emptyVisitCounters, type VisitCounters } from "@/lib/metrics/visit"

function sumVisitCounters(parts: readonly VisitCounters[]): VisitCounters {
  return parts.reduce((acc, part) => ({
    homeOpens: acc.homeOpens + part.homeOpens,
    homeSeconds: acc.homeSeconds + part.homeSeconds,
    cartaOpens: acc.cartaOpens + part.cartaOpens,
    cartaSeconds: acc.cartaSeconds + part.cartaSeconds,
    reservationOpens: acc.reservationOpens + part.reservationOpens,
    reservationSeconds: acc.reservationSeconds + part.reservationSeconds,
    reservationReached: acc.reservationReached + part.reservationReached,
    reservationSaved: acc.reservationSaved + part.reservationSaved,
    reservationSavedSeconds: acc.reservationSavedSeconds + part.reservationSavedSeconds,
    reservationSavedSamples: acc.reservationSavedSamples + part.reservationSavedSamples,
  }), emptyVisitCounters)
}

export { sumVisitCounters }