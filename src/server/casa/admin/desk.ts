import "server-only"

import { CasaAccessError } from "@/lib/casa/access"
import type { CasaPermission } from "@/lib/casa/permissions"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { ReservationError } from "@/lib/reservations/errors"
import { authorizeCasaWrite, requireCasaPermission } from "@/server/casa/authorization/service"
import { readParityDesk, runParityDesk } from "@/server/casa/admin/parity-desk"
import {
  createCasaBlock,
  createCasaCombination,
  createCasaException,
  createCasaTable,
  createCasaZone,
  readCasaOperations,
  saveCasaOperationsSettings,
  updateCasaTable,
  updateCasaZone,
} from "@/server/casa/operations/service"
import { staffCasaReservation } from "@/server/casa/reservations/service"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

const viewPermission = {
  home: "reservations.read",
  reservations: "reservations.read",
  history: "reservations.read",
  service: "service.read",
  floor: "tables.read",
  availability: "availability.read",
  settings: "settings.read",
} as const

const actionPermission = {
  create: "reservations.create",
  confirm: "reservations.confirm",
  reject: "reservations.reject",
  cancel: "reservations.cancel",
  reschedule: "reservations.reschedule",
  note: "reservations.note",
  assign: "reservations.assign",
  propose: "reservations.propose",
  arrive: "service.arrive",
  complete: "service.complete",
  detail: "reservations.read",
  zone: "zones.manage",
  table: "tables.manage",
  combination: "combinations.manage",
  block: "blocks.manage",
  exception: "exceptions.manage",
  settings: "settings.policies",
  "save-day": "settings.policies",
  "zone-update": "zones.manage",
  "table-update": "tables.manage",
} as const

type DeskView = keyof typeof viewPermission
type DeskAction = keyof typeof actionPermission

function permissionFor(action: string): CasaPermission {
  if (!(action in actionPermission)) throw new CasaAccessError("unknown-permission")
  return actionPermission[action as DeskAction]
}

const reservationPageSize = 40

function legacyMotorBlocked() {
  throw new ReservationError(409, "disabled", "Esa operación usa el motor anterior de mesas. Activa el motor parity o apaga PIU_CASA_RESERVATIONS_WRITES.")
}

function eventAt(value: unknown) {
  if (typeof value === "string") return value
  if (value && typeof value === "object" && "toDate" in value && typeof (value as { toDate: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  return ""
}

function normalizeDeskEvents(raw: unknown) {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null
      const row = item as { type?: unknown; at?: unknown }
      const type = typeof row.type === "string" ? row.type : ""
      const at = eventAt(row.at)
      if (!type || !at) return null
      return { type, at }
    })
    .filter((item): item is { type: string; at: string } => item !== null)
}

function reservationCursor(value: string | null) {
  if (!value) return null
  if (!value.includes("|")) return { parityId: value }
  const split = value.split("|")
  const date = split[0]
  const createdAt = split.slice(1).join("|")
  if (!date || !createdAt) return null
  return { date, createdAt }
}

async function listReservationsLegacy(cursor: { date: string; createdAt: string } | null) {
  assertCasaDataTarget()
  let query = getDb().collection("branches").doc("casa-piu").collection("reservations").orderBy("date").orderBy("createdAt", "desc").limit(reservationPageSize)
  if (cursor) query = query.startAfter(cursor.date, cursor.createdAt)
  const snap = await query.get()
  const items = snap.docs.map((item) => {
    const data = item.data()
    return {
      id: item.id,
      publicCode: String(data.publicCode ?? data.referenceCode ?? ""),
      date: String(data.date ?? ""),
      time: String(data.start ?? data.preferredTime ?? ""),
      partySize: typeof data.partySize === "number" ? data.partySize : 0,
      zoneId: "",
      zoneName: "",
      status: String(data.status ?? ""),
      name: String(data.customerName ?? ""),
      phone: String(data.customerPhone ?? ""),
      notes: String(data.notes ?? ""),
      tableIds: Array.isArray(data.tableIds) ? data.tableIds.filter((value): value is string => typeof value === "string") : [],
      proposedDate: typeof data.proposedDate === "string" ? data.proposedDate : "",
      proposedTime: typeof data.proposedTime === "string" ? data.proposedTime : "",
      createdAt: String(data.createdAt ?? ""),
      revision: typeof data.revision === "number" ? data.revision : 1,
      internalNotes: typeof data.internalNotes === "string" ? data.internalNotes : "",
      events: normalizeDeskEvents(data.events),
      tableLabel: typeof data.tableLabel === "string" ? data.tableLabel : "",
    }
  })
  const last = snap.docs.at(-1)
  const nextCursor = snap.size === reservationPageSize && last ? `${String(last.get("date") ?? "")}|${String(last.get("createdAt") ?? "")}` : null
  return { items, nextCursor }
}

async function readCasaDesk(actor: unknown, view: string, cursorValue: string | null = null, serviceDate: string | null = null) {
  if (!(view in viewPermission)) throw new CasaAccessError("unknown-permission")
  const parity = casaReservationWritesEnabled()
  if (parity) {
    const mapped = view === "home" ? "reservations" : view
    const cursor = reservationCursor(cursorValue)
    const idCursor = cursor && "parityId" in cursor ? cursor.parityId : cursorValue
    return readParityDesk(actor, mapped, idCursor ?? null, serviceDate)
  }
  if (view === "home") {
    try {
      await requireCasaPermission(actor, "reservations.read")
    } catch (error) {
      if (error instanceof CasaAccessError) return { view, items: [], nextCursor: null }
      throw error
    }
    const page = await listReservationsLegacy(null)
    return { view, items: page.items, nextCursor: page.nextCursor }
  }
  await requireCasaPermission(actor, viewPermission[view as DeskView])
  if (view === "floor" || view === "availability" || view === "settings") {
    const operations = await readCasaOperations()
    return { view, operations }
  }
  const cursor = reservationCursor(cursorValue)
  if (!cursor || "parityId" in cursor) return { view, items: [], nextCursor: null }
  const page = await listReservationsLegacy(cursor)
  return { view, items: page.items, nextCursor: page.nextCursor }
}

async function runCasaDesk(actor: unknown, body: Record<string, unknown>, now = new Date()) {
  const action = typeof body.action === "string" ? body.action : ""
  const parity = casaReservationWritesEnabled()
  const legacyLayout = ["zone", "table", "combination", "block", "exception", "zone-update", "table-update"]
  if (parity) {
    if (legacyLayout.includes(action)) legacyMotorBlocked()
    try {
      return await runParityDesk(actor, body, now)
    } catch (error) {
      if (error instanceof ReservationError) throw error
      throw error
    }
  }
  const permission = permissionFor(action)
  const gate = async (tx: Parameters<typeof authorizeCasaWrite>[2]) => {
    await authorizeCasaWrite(actor, permission, tx)
  }
  if (action === "zone") return createCasaZone(String(body.id ?? ""), body.input as never, gate)
  if (action === "table") return createCasaTable(String(body.id ?? ""), body.input as never, gate)
  if (action === "combination") return createCasaCombination(String(body.id ?? ""), body.input as never, gate)
  if (action === "block") return createCasaBlock(String(body.id ?? ""), body.input as never, gate)
  if (action === "exception") return createCasaException(String(body.id ?? ""), body.input as never, gate)
  if (action === "settings") return saveCasaOperationsSettings(body.input as never, gate)
  if (action === "zone-update") return updateCasaZone(String(body.id ?? ""), body.input as never, gate)
  if (action === "table-update") return updateCasaTable(String(body.id ?? ""), body.input as never, gate)
  const request = body.request
  const extra = {
    notes: typeof body.notes === "string" ? body.notes : undefined,
    tableIds: Array.isArray(body.tableIds) ? body.tableIds.filter((value): value is string => typeof value === "string") : undefined,
    proposedDate: typeof body.proposedDate === "string" ? body.proposedDate : undefined,
    proposedTime: typeof body.proposedTime === "string" ? body.proposedTime : undefined,
    proposedZoneId: typeof body.proposedZoneId === "string" ? body.proposedZoneId : undefined,
  }
  return staffCasaReservation({
    gate,
    action: action as never,
    now,
    rateKey: `staff:${permission}`,
    id: typeof body.id === "string" ? body.id : undefined,
    request,
    extra,
  })
}

export { readCasaDesk, runCasaDesk }
export type { DeskAction, DeskView }