import "server-only"

import { z } from "zod"

import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { clientAddress } from "@/lib/reservations/client-address"
import { ReservationError } from "@/lib/reservations/errors"
import { trackingLimits } from "@/lib/reservations/tracking"
import { cancelReservationByCustomer } from "@/server/casa/reservations/parity-service"
import { locatePublicReservation, readPublicStatus } from "@/server/casa/reservations/parity-tracking"

const cancelNoStore = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
}

const bodySchema = z
  .object({
    credential: z.string().min(1).max(trackingLimits.maxCredentialLength),
  })
  .strict()

function originAllowed(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin) return true
  try {
    const host = new URL(origin).host.toLowerCase()
    const expected = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "")
      .split(",")[0]
      .trim()
      .toLowerCase()
    return expected.length > 0 && host === expected
  } catch {
    return false
  }
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cancelNoStore })
}

function fail(error: unknown) {
  if (error instanceof ReservationError) return reply({ ok: false, message: error.message }, error.status)
  return reply({ ok: false, message: "No pudimos cancelar la reserva." }, 500)
}

async function postCasaReservationCancel(request: Request) {
  if (!originAllowed(request)) return reply({ ok: false, message: "No se pudo completar la operación." }, 403)
  if (!casaReservationWritesEnabled()) {
    return reply({ ok: false, message: "Las reservas en línea no están disponibles." }, 503)
  }
  const length = Number(request.headers.get("content-length") ?? "0")
  if (Number.isFinite(length) && length > trackingLimits.maxBodyLength) {
    return reply({ ok: false, message: "No pudimos leer la consulta." }, 400)
  }
  let raw = ""
  try {
    raw = await request.text()
  } catch {
    return reply({ ok: false, message: "No pudimos leer la consulta." }, 400)
  }
  if (raw.length > trackingLimits.maxBodyLength) {
    return reply({ ok: false, message: "No pudimos leer la consulta." }, 400)
  }
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return reply({ ok: false, message: "Pega el enlace completo de seguimiento." }, 400)
  }
  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) return reply({ ok: false, message: "Pega el enlace completo de seguimiento." }, 400)

  const address = clientAddress(request.headers.get("x-forwarded-for"), request.headers.get("cf-connecting-ip"))
  try {
    const reservationId = await locatePublicReservation(parsed.data.credential, address)
    await cancelReservationByCustomer(reservationId)
    const status = await readPublicStatus(parsed.data.credential, address)
    return reply({ ok: true, status })
  } catch (error) {
    return fail(error)
  }
}

export { cancelNoStore, postCasaReservationCancel }
