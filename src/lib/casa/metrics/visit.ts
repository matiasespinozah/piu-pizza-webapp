import { maxStaySeconds } from "@/lib/metrics/carta-visit"

type CasaVisitSurface = "casa-home" | "casa-carta" | "casa-reservas"

type CasaVisitBeacon = {
  surface: CasaVisitSurface
  seconds: number
}

type CasaVisitCounters = {
  homeOpens: number
  homeSeconds: number
  cartaOpens: number
  cartaSeconds: number
  reservationOpens: number
  reservationSeconds: number
}

const emptyCasaVisitCounters: CasaVisitCounters = {
  homeOpens: 0,
  homeSeconds: 0,
  cartaOpens: 0,
  cartaSeconds: 0,
  reservationOpens: 0,
  reservationSeconds: 0,
}

function wholeSeconds(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= maxStaySeconds
}

function readCasaVisitBeacon(value: unknown): CasaVisitBeacon | null {
  if (!value || typeof value !== "object") return null
  const body = value as { surface?: unknown; seconds?: unknown }
  if (body.surface !== "casa-home" && body.surface !== "casa-carta" && body.surface !== "casa-reservas") return null
  if (!wholeSeconds(body.seconds)) return null
  return { surface: body.surface, seconds: body.seconds as number }
}

export { emptyCasaVisitCounters, readCasaVisitBeacon }
export type { CasaVisitBeacon, CasaVisitCounters, CasaVisitSurface }