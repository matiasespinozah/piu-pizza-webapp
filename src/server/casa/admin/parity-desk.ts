import "server-only"

import { CasaAccessError } from "@/lib/casa/access"
import { CasaDataError } from "@/lib/casa/errors"
import { casaReservationZone } from "@/lib/casa/reservations/parity"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { ReservationError } from "@/lib/reservations/errors"
import type { ReservationListItem } from "@/lib/reservations/views"
import type { StaffAction } from "@/lib/reservations/transitions"
import { requireCasaPermission } from "@/server/casa/authorization/service"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { readCasaDayDemand, readCasaFloor, saveCasaDay, saveCasaFloor } from "@/server/casa/operations/restaurant-rules"
import {
  createStaffReservation,
  getReservationForStaff,
  listReservationHistory,
  listCasaServiceBoard,
  listReservationsForStaff,
  transitionReservation,
  type ListQuery,
} from "@/server/casa/reservations/parity-service"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"

type CasaReservationItem = {
  id: string
  publicCode: string
  date: string
  time: string
  partySize: number
  zoneId: string
  zoneName: string
  status: string
  name: string
  phone: string
  notes: string
  tableIds: string[]
  proposedDate: string
  proposedTime: string
  createdAt?: string
  revision?: number
  internalNotes?: string
  events?: { type: string; at: string }[]
  tableLabel?: string
}

function assertParityMotor() {
  if (!casaReservationWritesEnabled()) throw new CasaDataError("disabled")
}

function toCasaItem(row: ReservationListItem, extra?: { phone?: string; notes?: string; tableLabel?: string | null }): CasaReservationItem {
  return {
    id: row.id,
    publicCode: row.referenceCode,
    date: row.date,
    time: row.preferredTime,
    partySize: row.partySize,
    zoneId: "",
    zoneName: "",
    status: row.status,
    name: row.customerName,
    phone: extra?.phone ?? "",
    notes: extra?.notes ?? "",
    tableIds: [],
    proposedDate: "",
    proposedTime: "",
    createdAt: row.createdAt,
    revision: row.revision,
    tableLabel: extra?.tableLabel ?? undefined,
  }
}

async function enrichItem(row: ReservationListItem, session: Awaited<ReturnType<typeof casaParityStaffSession>>) {
  try {
    const detail = await getReservationForStaff(session, row.id)
    return toCasaItem(row, { phone: detail.customerPhone, notes: detail.notes, tableLabel: detail.tableLabel })
  } catch {
    return toCasaItem(row)
  }
}

function serviceDateOrToday(value: string | null | undefined) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayIsoInSantiago()
}

type DeskListQuery = {
  view?: string
  date?: string
  status?: string
  q?: string
  month?: string
  cursor?: string | null
}

async function readParityDesk(actor: unknown, view: string, cursor: string | null, serviceDate?: string | null, listQuery: DeskListQuery = {}) {
  if (!casaReservationWritesEnabled() && view !== "reservations" && view !== "history" && view !== "service" && view !== "floor" && view !== "availability" && view !== "settings") {
    throw new CasaDataError("disabled")
  }
  if (view === "settings" || view === "floor" || view === "availability") {
    await requireCasaPermission(actor, view === "settings" ? "settings.read" : "availability.read")
    const session = await casaParityStaffSession(actor, "settings.policies")
    const date = serviceDateOrToday(serviceDate)
    const floor = await readCasaFloor(session, date).catch(() => null)
    if (!floor) return { view, floor: null }
    if (view === "availability") {
      const demand = await readCasaDayDemand(session, date).catch(() => null)
      return { view, floor, demand, serviceDate: date }
    }
    return { view, floor, rules: floor.rules, confirmedCount: floor.confirmedCount }
  }

  await requireCasaPermission(actor, "reservations.read")
  const session = await casaParityStaffSession(actor)

  if (view === "history") {
    const page = await listReservationHistory(session, cursor ?? undefined)
    const items = await Promise.all(page.items.map((row) => enrichItem(row, session)))
    return { view, items, nextCursor: page.nextCursor, ready: page.ready }
  }

  if (view === "service") {
    const board = await listCasaServiceBoard(session)
    return { view, board }
  }

  const query: ListQuery = {
    view: listQuery.view,
    date: listQuery.date,
    status: listQuery.status,
    q: listQuery.q,
    month: listQuery.month,
    cursor: listQuery.cursor ?? cursor ?? undefined,
  }
  const page = await listReservationsForStaff(session, query)
  const items = await Promise.all(page.items.map((row) => enrichItem(row, session)))
  return { view, items, nextCursor: page.nextCursor, summary: page.summary, ready: page.ready }
}

const reservationActions = new Set<StaffAction>(["confirm", "reject", "cancel", "restore", "reschedule", "propose", "assign", "note", "arrive", "complete"])

async function runParityDesk(actor: unknown, body: Record<string, unknown>, now = new Date()) {
  assertParityMotor()
  const action = typeof body.action === "string" ? body.action : ""
  if (action === "settings") {
    await requireCasaPermission(actor, "settings.policies")
    const session = await casaParityStaffSession(actor, "settings.policies")
    return saveCasaFloor(session, body.input, body.section)
  }
  if (action === "save-day") {
    await requireCasaPermission(actor, "settings.policies")
    const session = await casaParityStaffSession(actor, "settings.policies")
    return saveCasaDay(session, body.day)
  }
  if (action === "detail") {
    await requireCasaPermission(actor, "reservations.read")
    const id = typeof body.id === "string" ? body.id : ""
    const session = await casaParityStaffSession(actor)
    const detail = await getReservationForStaff(session, id)
    const row = detail
    return enrichItem(row, session).then((item) => ({
      ...item,
      proposedDate: detail.proposedDate ?? "",
      proposedTime: detail.proposedTime ?? "",
      internalNotes: detail.internalNotes,
      events: detail.events.map((event) => ({ type: event.action, at: event.at })),
    }))
  }

  const permissionMap = {
    create: "reservations.create",
    confirm: "reservations.confirm",
    reject: "reservations.reject",
    cancel: "reservations.cancel",
    restore: "reservations.cancel",
    reschedule: "reservations.reschedule",
    propose: "reservations.propose",
    note: "reservations.note",
    assign: "reservations.assign",
    arrive: "service.arrive",
    complete: "service.complete",
  } as const
  const permission = action in permissionMap ? permissionMap[action as keyof typeof permissionMap] : null
  if (!permission) throw new CasaAccessError("unknown-permission")

  await requireCasaPermission(actor, permission)
  const session = await casaParityStaffSession(actor)

  if (action === "create") {
    const request = body.request
    if (!request || typeof request !== "object") throw new ReservationError(422, "invalid", "Revisa los datos de la reserva.")
    const raw = request as Record<string, unknown>
    const phoneRaw = typeof raw.customerPhone === "string" ? raw.customerPhone : ""
    const reservation = await createStaffReservation(
      session,
      {
        date: String(raw.date ?? ""),
        preferredTime: typeof raw.time === "string" ? raw.time : String(raw.preferredTime ?? ""),
        partySize: typeof raw.partySize === "number" ? raw.partySize : Number(raw.partySize ?? 2),
        preferredZone: casaReservationZone,
        customerName: String(raw.customerName ?? ""),
        customerPhone: phoneRaw,
        customerEmail: typeof raw.customerEmail === "string" ? raw.customerEmail : "",
        notes: typeof raw.notes === "string" ? raw.notes : "",
        tableLabel: typeof raw.tableLabel === "string" ? raw.tableLabel : undefined,
        confirm: body.confirm === true || raw.confirm === true,
        exceptionConfirmed: body.exceptionConfirmed === true,
        exceptionReason: typeof body.exceptionReason === "string" ? body.exceptionReason : undefined,
      },
      now,
    )
    return { id: reservation.id, publicCode: reservation.referenceCode, status: reservation.status }
  }

  const id = typeof body.id === "string" ? body.id : ""
  if (!id) throw new ReservationError(422, "invalid", "Falta la reserva.")
  let revision = typeof body.revision === "number" ? body.revision : 0
  if (!revision) {
    const current = await getReservationForStaff(session, id)
    revision = current.revision
  }

  if (reservationActions.has(action as StaffAction)) {
    const proposedZone = body.proposedZoneId === "terrace" ? "terrace" : body.proposedZoneId ? casaReservationZone : undefined
    const tableLabel =
      typeof body.tableLabel === "string"
        ? body.tableLabel
        : Array.isArray(body.tableIds) && body.tableIds.length
          ? String(body.tableIds[0])
          : undefined
    const result = await transitionReservation(
      session,
      {
        id,
        action: action as StaffAction,
        revision,
        reason: typeof body.reason === "string" ? body.reason : undefined,
        proposedDate: typeof body.proposedDate === "string" ? body.proposedDate : undefined,
        proposedTime: typeof body.proposedTime === "string" ? body.proposedTime : undefined,
        proposedZone,
        tableLabel,
        internalNotes: typeof body.notes === "string" ? body.notes : typeof body.internalNotes === "string" ? body.internalNotes : undefined,
        exceptionConfirmed: body.exceptionConfirmed === true,
      },
      now,
    )
    return result
  }

  throw new CasaAccessError("unknown-permission")
}

export { assertParityMotor, readParityDesk, runParityDesk, toCasaItem }
export type { CasaReservationItem }