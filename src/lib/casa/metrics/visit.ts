import { maxStaySeconds } from "@/lib/metrics/carta-visit"

type CasaVisitSurface = "casa-home" | "casa-carta" | "casa-reservas"

type CasaVisitBeacon = {
  surface: CasaVisitSurface
  seconds: number
  reached?: true
  savedSeconds?: number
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
  const body = value as { surface?: unknown; seconds?: unknown; reached?: unknown; savedSeconds?: unknown }
  if (body.surface !== "casa-home" && body.surface !== "casa-carta" && body.surface !== "casa-reservas") return null
  if (!wholeSeconds(body.seconds)) return null
  const beacon: CasaVisitBeacon = { surface: body.surface, seconds: body.seconds as number }
  if (body.reached !== undefined) {
    if (body.surface !== "casa-reservas" || body.reached !== true) return null
    beacon.reached = true
  }
  if (body.savedSeconds !== undefined) {
    if (body.surface !== "casa-reservas" || !wholeSeconds(body.savedSeconds)) return null
    beacon.savedSeconds = body.savedSeconds as number
  }
  return beacon
}

export { emptyCasaVisitCounters, readCasaVisitBeacon }
export type { CasaVisitBeacon, CasaVisitCounters, CasaVisitSurface }