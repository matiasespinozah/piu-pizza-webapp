import { NextResponse } from "next/server"

import { casaRequestHeader, casaRequestIsTrusted } from "@/lib/casa/session-policy"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { ReservationError } from "@/lib/reservations/errors"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaClosed } from "@/server/casa/authorization/http"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { FloorError, enableCasaFloor, saveCasaDay, saveCasaFloor } from "@/server/casa/operations/restaurant-rules"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

function fail(error: unknown) {
  if (error instanceof FloorError) {
    return NextResponse.json({ ok: false, message: error.message, issues: error.issues }, { status: error.status, headers: noStore })
  }
  if (error instanceof ReservationError) {
    return NextResponse.json({ ok: false, message: error.message }, { status: error.status, headers: noStore })
  }
  return NextResponse.json({ ok: false, message: "No se pudo guardar la configuración." }, { status: 500, headers: noStore })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  if (!casaReservationWritesEnabled()) {
    return NextResponse.json({ ok: false, message: "Las reservas Casa no están habilitadas." }, { status: 503, headers: noStore })
  }
  const trusted = casaRequestIsTrusted({
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    requestedWith: request.headers.get(casaRequestHeader),
  })
  if (!trusted) return NextResponse.json({ ok: false, message: "No se pudo completar la operación." }, { status: 403, headers: noStore })
  const identity = await readCasaSession()
  if (!identity) return NextResponse.json({ ok: false }, { status: 401, headers: noStore })

  const body = (await request.json().catch(() => null)) as { action?: unknown; rules?: unknown; day?: unknown; section?: unknown } | null
  try {
    const session = await casaParityStaffSession(identity, "settings.policies")
    if (body?.action === "save") {
      const rules = await saveCasaFloor(session, body.rules, body.section)
      return NextResponse.json({ ok: true, productionReady: rules.productionReady }, { headers: noStore })
    }
    if (body?.action === "save-day") {
      await saveCasaDay(session, body.day)
      return NextResponse.json({ ok: true }, { headers: noStore })
    }
    if (body?.action === "enable") {
      const rules = await enableCasaFloor(session)
      return NextResponse.json({ ok: true, productionReady: rules.productionReady }, { headers: noStore })
    }
    return NextResponse.json({ ok: false, message: "Esa acción no es válida." }, { status: 400, headers: noStore })
  } catch (error) {
    return fail(error)
  }
}