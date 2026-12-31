import { connection } from "next/server"
import { NextResponse } from "next/server"

import { casaPublicClosedResponse } from "@/lib/casa/public-http"
import { casaReservationZone } from "@/lib/casa/reservations/parity"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { clientAddress } from "@/lib/reservations/client-address"
import { ReservationError } from "@/lib/reservations/errors"
import { publicRules } from "@/lib/reservations/operations"
import { readPublicBody } from "@/lib/reservations/public-request"
import { getCasaDayOverride, getCasaOperationRules } from "@/server/casa/operations/restaurant-rules"
import { createPublicReservation } from "@/server/casa/reservations/parity-service"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

function originAllowed(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin) return true
  try {
    const host = new URL(origin).host.toLowerCase()
    const expected = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim().toLowerCase()
    return expected.length > 0 && host === expected
  } catch {
    return false
  }
}

function fail(error: unknown) {
  if (error instanceof ReservationError) {
    return NextResponse.json({ ok: false, code: error.code, message: error.message }, { status: error.status, headers: noStore })
  }
  return NextResponse.json({ ok: false, message: "No se pudo completar la operación." }, { status: 500, headers: noStore })
}

function withCasaZone(raw: string) {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return JSON.stringify({ ...parsed, preferredZone: casaReservationZone })
  } catch {
    return raw
  }
}

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaPublicClosedResponse()
  if (closed) return closed
  await connection()
  const date = new URL(request.url).searchParams.get("date") ?? ""
  const rules = await getCasaOperationRules()
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await getCasaDayOverride(date) : null
  return NextResponse.json({ enabled: casaReservationWritesEnabled(), rules: publicRules(rules), day }, { headers: noStore })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaPublicClosedResponse()
  if (closed) return closed
  if (!originAllowed(request)) {
    return NextResponse.json({ ok: false, message: "No se pudo completar la operación." }, { status: 403, headers: noStore })
  }
  const raw = withCasaZone(await request.text())
  try {
    const rules = await getCasaOperationRules()
    let date = ""
    try {
      const parsed = JSON.parse(raw) as { date?: unknown }
      date = typeof parsed.date === "string" ? parsed.date : ""
    } catch {
      date = ""
    }
    const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await getCasaDayOverride(date) : null
    const input = readPublicBody(raw, new Date(), { ...publicRules(rules), day })
    const forwarded = clientAddress(request.headers.get("x-forwarded-for"), request.headers.get("cf-connecting-ip"))
    const result = await createPublicReservation(input, forwarded)
    return NextResponse.json(
      { ok: true, duplicate: result.duplicate, request: result.receipt, trackingToken: result.trackingToken },
      { status: result.duplicate ? 200 : 201, headers: noStore },
    )
  } catch (error) {
    return fail(error)
  }
}