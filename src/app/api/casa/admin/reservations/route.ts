import { NextResponse } from "next/server"
import { z } from "zod"

import { casaRequestHeader, casaRequestIsTrusted } from "@/lib/casa/session-policy"
import { ReservationError } from "@/lib/reservations/errors"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaClosed } from "@/server/casa/authorization/http"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { createStaffReservation } from "@/server/casa/reservations/parity-service"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

const createBody = z
  .object({
    customerName: z.string().trim().min(2).max(80),
    customerPhone: z.string().trim().min(8).max(20),
    customerEmail: z.string().trim().max(200).optional(),
    date: z.string(),
    preferredTime: z.string(),
    partySize: z.number().int(),
    preferredZone: z.enum(["salon", "terrace"]).optional().default("salon"),
    notes: z.string().max(280).optional(),
    tableLabel: z.string().max(40).optional(),
    confirm: z.boolean().optional(),
    exceptionConfirmed: z.boolean().optional(),
    exceptionReason: z.string().max(160).optional(),
  })
  .strict()

function fail(error: unknown) {
  if (error instanceof ReservationError) {
    return NextResponse.json({ ok: false, code: error.code, message: error.message }, { status: error.status, headers: noStore })
  }
  return NextResponse.json({ ok: false, message: "No se pudo completar la operación." }, { status: 500, headers: noStore })
}

function trusted(request: Request) {
  return casaRequestIsTrusted({
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    requestedWith: request.headers.get(casaRequestHeader),
  })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  if (!trusted(request)) return NextResponse.json({ ok: false, message: "No se pudo completar la operación." }, { status: 403, headers: noStore })
  const identity = await readCasaSession()
  if (!identity) return NextResponse.json({ ok: false }, { status: 401, headers: noStore })
  const parsed = createBody.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ ok: false, message: "Revisa los datos de la reserva." }, { status: 400, headers: noStore })
  try {
    const session = await casaParityStaffSession(identity)
    const reservation = await createStaffReservation(session, { ...parsed.data, preferredZone: parsed.data.preferredZone ?? "salon" })
    return NextResponse.json({ ok: true, reservation }, { headers: noStore })
  } catch (error) {
    return fail(error)
  }
}
