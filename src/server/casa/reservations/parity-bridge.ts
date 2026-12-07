import "server-only"

import { createHash } from "node:crypto"

import { casaReservationZone } from "@/lib/casa/reservations/parity"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { ReservationError } from "@/lib/reservations/errors"
import { readPublicBody } from "@/lib/reservations/public-request"
import { publicRules } from "@/lib/reservations/operations"
import { normalizeChileMobile } from "@/lib/reservations/validation"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getCasaDayOverride, getCasaOperationRules } from "@/server/casa/operations/restaurant-rules"
import { createPublicReservation } from "@/server/casa/reservations/parity-service"

type DrillResult = { id: string; publicCode: string; token: string; repeated: boolean; status: string }

function keyHash(label: string) {
  return createHash("sha256").update(label).digest("hex")
}

/** Alta pública / emulador usando el mismo flujo que Restaurant (pendiente sin cupo). */
async function drillCasaReservationParity(raw: unknown, rateKey: string, now = new Date()): Promise<DrillResult> {
  assertCasaDataTarget()
  if (!casaReservationWritesEnabled()) throw new ReservationError(503, "disabled", "Las reservas en línea no están disponibles.")
  const rules = publicRules(await getCasaOperationRules())
  let parsed: Record<string, unknown> = {}
  try {
    parsed = typeof raw === "object" && raw ? (raw as Record<string, unknown>) : JSON.parse(String(raw))
  } catch {
    throw new ReservationError(422, "invalid", "Revisa los datos de la reserva.")
  }
  const date = typeof parsed.date === "string" ? parsed.date : ""
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await getCasaDayOverride(date) : null
  const body = JSON.stringify({
    idempotencyKey: typeof parsed.idempotencyKey === "string" ? parsed.idempotencyKey : keyHash("missing"),
    date,
    preferredTime: typeof parsed.time === "string" ? parsed.time : typeof parsed.preferredTime === "string" ? parsed.preferredTime : "",
    partySize: typeof parsed.partySize === "number" ? parsed.partySize : 2,
    preferredZone: casaReservationZone,
    customerName: typeof parsed.customerName === "string" ? parsed.customerName : "Prueba",
    customerPhone: typeof parsed.customerPhone === "string" ? parsed.customerPhone : "+56911111111",
    customerEmail: typeof parsed.customerEmail === "string" ? parsed.customerEmail : "prueba@ejemplo.cl",
    notes: typeof parsed.notes === "string" ? parsed.notes : "",
    marketingOptIn: parsed.marketingOptIn === true,
    termsAccepted: parsed.termsAccepted !== false,
  })
  const input = readPublicBody(body, now, { ...rules, day })
  if (!normalizeChileMobile(input.customerPhone)) throw new ReservationError(422, "invalid", "Ingresa un celular chileno válido.")
  const result = await createPublicReservation(input, rateKey, now)
  return {
    id: input.idempotencyKey,
    publicCode: result.receipt.referenceCode,
    token: result.trackingToken ?? "",
    repeated: result.duplicate,
    status: result.receipt.status,
  }
}

export { drillCasaReservationParity }