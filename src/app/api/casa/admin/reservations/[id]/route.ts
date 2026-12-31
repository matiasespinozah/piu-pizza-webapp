import { NextResponse } from "next/server"
import { z } from "zod"

import { casaRequestHeader, casaRequestIsTrusted } from "@/lib/casa/session-policy"
import { ReservationError } from "@/lib/reservations/errors"
import { staffActions, type StaffAction } from "@/lib/reservations/transitions"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaClosed } from "@/server/casa/authorization/http"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { getReservationForStaff, transitionReservation } from "@/server/casa/reservations/parity-service"
import { activeTrackingTokenForStaff, issueReservationTracking, revokeReservationTracking } from "@/server/casa/reservations/parity-tracking"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

const transitionBody = z
  .object({
    action: z.enum(staffActions),
    revision: z.number().int().positive(),
    reason: z.string().max(160).optional(),
    proposedDate: z.string().optional(),
    proposedTime: z.string().optional(),
    proposedZone: z.enum(["salon", "terrace"]).optional(),
    tableLabel: z.string().max(40).optional(),
    internalNotes: z.string().max(280).optional(),
    exceptionConfirmed: z.boolean().optional(),
  })
  .strict()

const trackingBody = z
  .object({
    action: z.enum(["issue_tracking", "revoke_tracking", "share_tracking"]),
    revision: z.number().int().positive(),
  })
  .strict()

const patchBody = z.union([transitionBody, trackingBody])

function fail(error: unknown) {
  if (error instanceof ReservationError) {
    return NextResponse.json({ ok: false, code: error.code, message: error.message }, { status: error.status, headers: noStore })
  }
  return NextResponse.json({ ok: false, message: "No se pudo completar la operación." }, { status: 500, headers: noStore })
}

type RouteContext = { params: Promise<{ id: string }> }

async function sessionOf() {
  const identity = await readCasaSession()
  if (!identity) return null
  return casaParityStaffSession(identity)
}

export async function GET(request: Request, context: RouteContext) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  const session = await sessionOf()
  if (!session) return NextResponse.json({ ok: false }, { status: 401, headers: noStore })
  const { id } = await context.params
  try {
    const reservation = await getReservationForStaff(session, id)
    return NextResponse.json({ ok: true, reservation }, { headers: noStore })
  } catch (error) {
    return fail(error)
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  const trusted = casaRequestIsTrusted({
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    requestedWith: request.headers.get(casaRequestHeader),
  })
  if (!trusted) return NextResponse.json({ ok: false, message: "No se pudo completar la operación." }, { status: 403, headers: noStore })
  const session = await sessionOf()
  if (!session) return NextResponse.json({ ok: false }, { status: 401, headers: noStore })

  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ ok: false, message: "No pudimos leer la solicitud." }, { status: 400, headers: noStore })
  }
  const parsed = patchBody.safeParse(json)
  if (!parsed.success) return NextResponse.json({ ok: false, message: "Ese cambio no es válido." }, { status: 400, headers: noStore })

  const { id } = await context.params
  try {
    let trackingToken: string | null = null
    const data = parsed.data
    if (data.action === "share_tracking") {
      trackingToken = await activeTrackingTokenForStaff(session, id)
      if (!trackingToken) {
        const current = await getReservationForStaff(session, id)
        trackingToken = await issueReservationTracking(session, id, current.revision)
      }
    } else if (data.action === "issue_tracking") {
      trackingToken = await issueReservationTracking(session, id, data.revision)
    } else if (data.action === "revoke_tracking") {
      await revokeReservationTracking(session, id, data.revision)
    } else if ((staffActions as readonly string[]).includes(data.action)) {
      await transitionReservation(session, {
        id,
        action: data.action as StaffAction,
        revision: data.revision,
        reason: "reason" in data ? data.reason : undefined,
        proposedDate: "proposedDate" in data ? data.proposedDate : undefined,
        proposedTime: "proposedTime" in data ? data.proposedTime : undefined,
        proposedZone: "proposedZone" in data && data.proposedZone ? data.proposedZone : "salon",
        tableLabel: "tableLabel" in data ? data.tableLabel : undefined,
        internalNotes: "internalNotes" in data ? data.internalNotes : undefined,
        exceptionConfirmed: "exceptionConfirmed" in data ? data.exceptionConfirmed : undefined,
      })
      if (data.action === "reschedule") {
        trackingToken = await activeTrackingTokenForStaff(session, id)
        if (!trackingToken) {
          const current = await getReservationForStaff(session, id)
          trackingToken = await issueReservationTracking(session, id, current.revision)
        }
      }
    }
    const reservation = await getReservationForStaff(session, id)
    return NextResponse.json(trackingToken ? { ok: true, reservation, trackingToken } : { ok: true, reservation }, { headers: noStore })
  } catch (error) {
    return fail(error)
  }
}
