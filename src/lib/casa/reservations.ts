import { z } from "zod"

import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId, requireVisitDate } from "@/lib/casa/ids"
import type { CasaOperationsGraph } from "@/lib/casa/operations"
import { resolveCasaDay } from "@/lib/casa/operations-rules"
import { clockToMinutes, santiagoParts } from "@/lib/casa/time"
import { canTransition, nextStatus, type StaffAction } from "@/lib/reservations/transitions"
import type { ReservationStatus } from "@/lib/reservations/types"

const casaReservationLimits = {
  createsPerHour: 8,
  availabilityPerHour: 30,
  statusPerHour: 20,
  /** Tope técnico del documento del día, no un cupo comercial. */
  occupationsPerDay: 80,
} as const

/**
 * Propuesta para producción (no activa; emulador sigue en `casaReservationLimits`).
 * Clave de rate: creación por IP, disponibilidad por IP, estado por token hash.
 */
const casaReservationProductionPolicy = {
  /** 12/h por IP: ~1 intento cada 5 min; cubre familia reintentando sin abrir a bots. */
  createsPerHour: 12,
  /** 40/h por IP: polling de horarios en flujo de reserva (p. ej. 8 consultas × 5 pasos). */
  availabilityPerHour: 40,
  /** 30/h por token hash de seguimiento: consultas y cambios del cliente sin SMS. */
  statusPerHour: 30,
  /** Tope duro del documento del día; ya usado en motor y coordinación. */
  occupationsPerDay: 80,
} as const

const casaPublicReferenceMax = 999_999

const consumingStatuses = ["pending", "confirmed", "reschedule_requested", "arrived"] as const

type CasaReservationAction = StaffAction

type CasaAvailabilityReason =
  | "ok"
  | "disabled"
  | "unconfigured"
  | "closed"
  | "lead"
  | "outside"
  | "duration"
  | "zone"
  | "blocked"
  | "capacity"
  | "online"
  | "walk-in"
  | "table"
  | "overlap"
  | "hold"

type CasaOccupation = {
  reservationId: string
  tableIds: string[]
  zoneId: string
  date: string
  startMin: number
  endMin: number
  covers: number
  consuming: boolean
  kind: "reservation" | "hold"
  expiresAt: string | null
}

type CasaReservationRequest = {
  idempotencyKey: string
  date: string
  time: string
  partySize: number
  zoneId: string
  customerName: string
  customerPhone: string
  customerEmail: string
  notes: string
}

const requestSchema = z
  .object({
    idempotencyKey: z.string(),
    date: z.string(),
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    partySize: z.number().int(),
    zoneId: z.string(),
    customerName: z.string().trim().min(2).max(80),
    customerPhone: z.string().trim().min(8).max(20),
    customerEmail: z.string().trim().max(120),
    notes: z.string().trim().max(280),
  })
  .strict()

function parseCasaReservationRequest(data: unknown): CasaReservationRequest {
  const parsed = requestSchema.safeParse(data)
  if (!parsed.success) throw new CasaDataError("invalid-document")
  if (!/^[a-f0-9]{64}$/.test(parsed.data.idempotencyKey)) throw new CasaDataError("invalid-document")
  requireVisitDate(parsed.data.date)
  requireDocumentId(parsed.data.zoneId)
  if (parsed.data.customerEmail !== "" && !/^[^\s@]+@[^\s@]+$/.test(parsed.data.customerEmail)) {
    throw new CasaDataError("invalid-document")
  }
  return parsed.data
}

function parseCasaReservationChange(data: unknown): Omit<CasaReservationRequest, "idempotencyKey"> {
  if (!data || typeof data !== "object") throw new CasaDataError("invalid-document")
  const record = { ...(data as Record<string, unknown>) }
  delete record.idempotencyKey
  const parsed = parseCasaReservationRequest({ ...record, idempotencyKey: "a".repeat(64) })
  return {
    date: parsed.date,
    time: parsed.time,
    partySize: parsed.partySize,
    zoneId: parsed.zoneId,
    customerName: parsed.customerName,
    customerPhone: parsed.customerPhone,
    customerEmail: parsed.customerEmail,
    notes: parsed.notes,
  }
}

function casaRequestHash(request: CasaReservationRequest) {
  return JSON.stringify({
    date: request.date,
    time: request.time,
    partySize: request.partySize,
    zoneId: request.zoneId,
    customerName: request.customerName,
    customerPhone: request.customerPhone,
    customerEmail: request.customerEmail,
    notes: request.notes,
  })
}

function formatCasaReference(value: number) {
  if (!Number.isInteger(value) || value < 0 || value > casaPublicReferenceMax) return null
  if (value <= 9999) return `CASA-${String(value).padStart(4, "0")}`
  return `CASA-${String(value)}`
}

function claimCasaReference(taken: ReadonlySet<string>, draw: () => number) {
  const seen = new Set<string>()
  for (let count = 0; count < 32 && seen.size < 8; count += 1) {
    const code = formatCasaReference(draw())
    if (!code || seen.has(code)) continue
    seen.add(code)
    if (!taken.has(code)) return code
  }
  return null
}

function casaReferencePattern() {
  return /^CASA-\d{4,6}$/
}

/**
 * Instante civil en America/Santiago, con las reglas de zona del entorno.
 * No usa un desfase fijo. Devuelve null si la hora no existe o si hay dos instantes posibles.
 */
function instantInSantiago(isoDate: string, minutes: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || minutes < 0 || minutes >= 24 * 60) return null
  const [year, month, day] = isoDate.split("-").map(Number)
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  const desiredUtc = Date.UTC(year, month - 1, day, hour, minute)
  let utc = desiredUtc
  for (let pass = 0; pass < 4; pass += 1) {
    const seen = santiagoParts(new Date(utc))
    const [seenYear, seenMonth, seenDay] = seen.iso.split("-").map(Number)
    const got = Date.UTC(seenYear, seenMonth - 1, seenDay, Math.floor(seen.minutes / 60), seen.minutes % 60)
    const delta = desiredUtc - got
    if (delta === 0) break
    utc += delta
  }
  const resolved = new Date(utc)
  const parts = santiagoParts(resolved)
  if (parts.iso !== isoDate || parts.minutes !== minutes) return null
  for (const shift of [-60, 60]) {
    const other = santiagoParts(new Date(resolved.getTime() + shift * 60_000))
    if (other.iso === isoDate && other.minutes === minutes) return null
  }
  return resolved
}

function occupationIsLive(occupation: CasaOccupation, now: Date) {
  if (!occupation.consuming) return false
  if (occupation.kind === "hold" && occupation.expiresAt !== null && occupation.expiresAt <= now.toISOString()) return false
  return true
}

function overlaps(start: number, end: number, occupation: CasaOccupation) {
  return occupation.startMin < end && start < occupation.endMin
}

function liveOccupations(occupations: readonly CasaOccupation[], now: Date) {
  return occupations.filter((occupation) => occupationIsLive(occupation, now))
}

type CasaAssignment = { tableIds: string[]; startMin: number; endMin: number }

function assignCasaTables(input: {
  graph: CasaOperationsGraph
  occupations: readonly CasaOccupation[]
  zoneId: string
  partySize: number
  startMin: number
  endMin: number
  now: Date
  ignoreReservationId?: string
  blockedTableIds?: readonly string[]
}): CasaAssignment | CasaAvailabilityReason {
  const zone = input.graph.zones.find((item) => item.id === input.zoneId)
  if (!zone || zone.data.status !== "active" || !zone.data.onlineReservable) return "zone"
  const busy = new Set<string>()
  for (const occupation of liveOccupations(input.occupations, input.now)) {
    if (occupation.reservationId === input.ignoreReservationId) continue
    if (!overlaps(input.startMin, input.endMin, occupation)) continue
    for (const tableId of occupation.tableIds) busy.add(tableId)
  }
  const permanent = new Set<string>()
  for (const combination of input.graph.combinations) {
    if (!combination.data.active || (combination.data.binding ?? "permanent") === "temporary") continue
    if (combination.data.zoneId !== input.zoneId) continue
    for (const tableId of combination.data.tableIds) permanent.add(tableId)
  }
  const open = input.graph.tables.filter(
    (table) =>
      table.data.zoneId === input.zoneId &&
      table.data.active &&
      table.data.onlineReservable &&
      !permanent.has(table.id) &&
      !(input.blockedTableIds ?? []).includes(table.id),
  )
  const tables = open.filter((table) => !busy.has(table.id))
  const singles = tables
    .filter((table) => table.data.seatsMin <= input.partySize && table.data.seatsMax >= input.partySize)
    .sort((a, b) => a.data.seatsMax - b.data.seatsMax || a.id.localeCompare(b.id))
  if (singles[0]) return { tableIds: [singles[0].id], startMin: input.startMin, endMin: input.endMin }

  const groups = input.graph.combinations.filter(
    (combination) =>
      combination.data.active &&
      combination.data.onlineReservable &&
      combination.data.zoneId === input.zoneId &&
      combination.data.tableIds.every((id) => !busy.has(id) && !(input.blockedTableIds ?? []).includes(id)),
  )
  const fitting = groups
    .map((combination) => {
      const members = combination.data.tableIds.map((id) => input.graph.tables.find((table) => table.id === id))
      if (members.some((table) => !table || !table.data.active || !table.data.onlineReservable)) return null
      const present = members.flatMap((table) => (table ? [table] : []))
      const seats = present.reduce((sum, table) => sum + table.data.seatsMax, 0)
      const glued = (combination.data.binding ?? "permanent") === "permanent"
      if (!glued && present.some((table) => table.data.seatsMax >= input.partySize && table.data.seatsMin <= input.partySize)) return null
      if (seats < input.partySize) return null
      return { ids: combination.data.tableIds, seats, glued }
    })
    .filter((item): item is { ids: string[]; seats: number; glued: boolean } => item !== null)
    .sort((a, b) => Number(b.glued) - Number(a.glued) || a.seats - b.seats)
  if (fitting[0]) return { tableIds: fitting[0].ids, startMin: input.startMin, endMin: input.endMin }
  if (open.length === 0 && groups.length === 0) return "table"
  return busy.size > 0 ? "overlap" : "table"
}

function blockedInterval(graph: CasaOperationsGraph, date: string, zoneId: string, tableIds: readonly string[], startMin: number, endMin: number) {
  for (const block of graph.blocks) {
    if (!block.data.active || block.data.date !== date) continue
    const fullDay = block.data.startsAt === null || block.data.endsAt === null
    const blockStart = fullDay || !block.data.startsAt ? 0 : clockToMinutes(block.data.startsAt)
    const blockEnd = fullDay || !block.data.endsAt ? 24 * 60 : clockToMinutes(block.data.endsAt)
    const hits = blockStart < endMin && startMin < blockEnd
    if (!hits) continue
    if (block.data.scope === "venue") return true
    if (block.data.scope === "zone" && block.data.targetId === zoneId) return true
    if (block.data.scope === "table" && block.data.targetId && tableIds.includes(block.data.targetId)) return true
  }
  return false
}

function concurrentCovers(occupations: readonly CasaOccupation[], startMin: number, endMin: number, now: Date, ignoreReservationId?: string) {
  return liveOccupations(occupations, now)
    .filter((occupation) => occupation.reservationId !== ignoreReservationId && overlaps(startMin, endMin, occupation))
    .reduce((sum, occupation) => sum + occupation.covers, 0)
}

function explainCasaSlot(input: {
  graph: CasaOperationsGraph
  occupations: readonly CasaOccupation[]
  request: Pick<CasaReservationRequest, "date" | "time" | "partySize" | "zoneId">
  now: Date
  branchDisabled: boolean
  drill: boolean
  ignoreReservationId?: string
}): { ok: true; assignment: CasaAssignment; zoneName: string } | { ok: false; reason: CasaAvailabilityReason } {
  if (input.branchDisabled && !input.drill) return { ok: false, reason: "disabled" }
  const settings = input.graph.settings
  if (!settings?.week || settings.policies.durationMinutes === null || settings.policies.slotMinutes === null) {
    return { ok: false, reason: "unconfigured" }
  }
  if (settings.policies.minParty === null || settings.policies.maxParty === null || settings.capacity.onlineCovers === null || settings.capacity.operationalCovers === null || settings.capacity.walkInCovers === null) {
    return { ok: false, reason: "unconfigured" }
  }
  if (input.request.partySize < settings.policies.minParty || input.request.partySize > settings.policies.maxParty) {
    return { ok: false, reason: "capacity" }
  }
  const resolved = resolveCasaDay(input.request.date, input.graph)
  if (!resolved || resolved.closed || resolved.privateEvent || resolved.reservations.length === 0) return { ok: false, reason: "closed" }
  const startMin = clockToMinutes(input.request.time)
  const duration = settings.policies.durationMinutes
  const endMin = startMin + duration
  if (endMin >= 24 * 60) return { ok: false, reason: "duration" }
  const inside = resolved.reservations.some((window) => clockToMinutes(window.opensAt) <= startMin && startMin < clockToMinutes(window.closesAt))
  if (!inside) return { ok: false, reason: "outside" }
  const serviceEnd = resolved.service.reduce((max, window) => Math.max(max, clockToMinutes(window.closesAt)), 0)
  if (endMin > serviceEnd) return { ok: false, reason: "duration" }
  if ((endMin - startMin) % settings.policies.slotMinutes !== 0) return { ok: false, reason: "outside" }
  const startAt = instantInSantiago(input.request.date, startMin)
  if (!startAt || settings.policies.minLeadMinutes === null || settings.policies.maxLeadDays === null) return { ok: false, reason: "unconfigured" }
  const leadMs = startAt.getTime() - input.now.getTime()
  if (leadMs < settings.policies.minLeadMinutes * 60_000) return { ok: false, reason: "lead" }
  if (leadMs > settings.policies.maxLeadDays * 24 * 60 * 60_000) return { ok: false, reason: "lead" }
  if (resolved.offlineZoneIds.includes(input.request.zoneId)) return { ok: false, reason: "zone" }
  const used = concurrentCovers(input.occupations, startMin, endMin, input.now, input.ignoreReservationId)
  if (used + input.request.partySize > settings.capacity.operationalCovers) return { ok: false, reason: "capacity" }
  if (used + input.request.partySize > settings.capacity.onlineCovers) {
    return { ok: false, reason: settings.capacity.walkInCovers > 0 ? "walk-in" : "online" }
  }
  if (blockedInterval(input.graph, input.request.date, input.request.zoneId, [], startMin, endMin)) return { ok: false, reason: "blocked" }
  const blockedTableIds = input.graph.blocks.flatMap((block) => {
    if (!block.data.active || block.data.date !== input.request.date || block.data.scope !== "table" || !block.data.targetId) return []
    const fullDay = block.data.startsAt === null || block.data.endsAt === null
    const blockStart = fullDay || !block.data.startsAt ? 0 : clockToMinutes(block.data.startsAt)
    const blockEnd = fullDay || !block.data.endsAt ? 24 * 60 : clockToMinutes(block.data.endsAt)
    return blockStart < endMin && startMin < blockEnd ? [block.data.targetId] : []
  })
  const assigned = assignCasaTables({
    graph: input.graph,
    occupations: input.occupations,
    zoneId: input.request.zoneId,
    partySize: input.request.partySize,
    startMin,
    endMin,
    now: input.now,
    ignoreReservationId: input.ignoreReservationId,
    blockedTableIds,
  })
  if (typeof assigned === "string") {
    const blockedWouldFit = input.graph.tables.some(
      (table) =>
        blockedTableIds.includes(table.id) &&
        table.data.zoneId === input.request.zoneId &&
        table.data.active &&
        table.data.onlineReservable &&
        table.data.seatsMin <= input.request.partySize &&
        table.data.seatsMax >= input.request.partySize,
    )
    if (assigned === "table" && blockedWouldFit) return { ok: false, reason: "blocked" }
    return { ok: false, reason: assigned }
  }
  if (assigned.tableIds.some((id) => resolved.offlineTableIds.includes(id))) return { ok: false, reason: "blocked" }
  const zone = input.graph.zones.find((item) => item.id === input.request.zoneId)
  return { ok: true, assignment: assigned, zoneName: zone?.data.name ?? input.request.zoneId }
}

function casaSlotOptions(input: {
  graph: CasaOperationsGraph
  occupations: readonly CasaOccupation[]
  date: string
  partySize: number
  zoneId: string
  now: Date
  branchDisabled: boolean
  drill: boolean
}) {
  const settings = input.graph.settings
  const resolved = settings ? resolveCasaDay(input.date, input.graph) : null
  if (!resolved) return []
  const times = new Set<string>()
  for (const window of resolved.reservations) {
    const slot = settings?.policies.slotMinutes ?? 30
    for (let minute = clockToMinutes(window.opensAt); minute < clockToMinutes(window.closesAt); minute += slot) {
      const hour = String(Math.floor(minute / 60)).padStart(2, "0")
      const rest = String(minute % 60).padStart(2, "0")
      times.add(`${hour}:${rest}`)
    }
  }
  return [...times].flatMap((time) => {
    const result = explainCasaSlot({
      graph: input.graph,
      occupations: input.occupations,
      request: { date: input.date, time, partySize: input.partySize, zoneId: input.zoneId },
      now: input.now,
      branchDisabled: input.branchDisabled,
      drill: input.drill,
    })
    return result.ok ? [time] : []
  })
}

function casaTransition(from: ReservationStatus, action: CasaReservationAction) {
  if (!canTransition(from, action)) return null
  if (action === "note" || action === "assign") return from
  if (action === "restore") return "pending"
  return nextStatus[action]
}

function casaStatusConsumes(status: ReservationStatus) {
  return (consumingStatuses as readonly string[]).includes(status)
}

/** El panel de Casa ya ejecuta nota, asignación y propuesta. No quedan acciones diferidas. */
const casaDeferredActions = [] as const

function casaTransitionMatrix() {
  const statuses = ["pending", "confirmed", "rejected", "reschedule_requested", "cancelled", "arrived", "completed"] as const
  const actions = ["confirm", "reject", "reschedule", "cancel", "restore", "arrive", "complete"] as const
  return statuses.map((status) => ({
    status,
    consumes: casaStatusConsumes(status),
    terminal: actions.every((action) => casaTransition(status, action) === null),
    actions: Object.fromEntries(actions.map((action) => [action, casaTransition(status, action)])) as Record<
      (typeof actions)[number],
      ReservationStatus | null
    >,
  }))
}

function minutesToClock(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
}

function casaConfigChangeConflicts(
  occupations: readonly CasaOccupation[],
  change:
    | { kind: "zone-off"; zoneId: string }
    | { kind: "table-off"; tableId: string }
    | { kind: "seats"; tableId: string; seatsMax: number }
    | { kind: "close-day"; date: string }
    | { kind: "block"; date: string; scope: "venue" | "zone" | "table"; targetId: string | null; startMin: number | null; endMin: number | null }
    | { kind: "online"; onlineCovers: number },
  now: Date,
) {
  const live = liveOccupations(occupations, now)
  if (change.kind === "zone-off") return live.some((item) => item.zoneId === change.zoneId)
  if (change.kind === "table-off") return live.some((item) => item.tableIds.includes(change.tableId))
  if (change.kind === "seats") return live.some((item) => item.tableIds.includes(change.tableId) && item.covers > change.seatsMax)
  if (change.kind === "close-day") return live.some((item) => item.date === change.date)
  if (change.kind === "online") {
    const dates = new Set(live.map((item) => item.date))
    for (const date of dates) {
      const sameDay = live.filter((item) => item.date === date)
      const points = sameDay.flatMap((item) => [item.startMin, item.endMin])
      for (const point of points) {
        const load = sameDay.filter((item) => item.startMin <= point && point < item.endMin).reduce((sum, item) => sum + item.covers, 0)
        if (load > change.onlineCovers) return true
      }
    }
    return false
  }
  const start = change.startMin ?? 0
  const end = change.endMin ?? 24 * 60
  return live.some((item) => {
    if (item.date !== change.date || !overlaps(start, end, item)) return false
    if (change.scope === "venue") return true
    if (change.scope === "zone") return item.zoneId === change.targetId
    return change.targetId !== null && item.tableIds.includes(change.targetId)
  })
}

function readCasaDay(id: string, data: unknown): { codes: string[]; occupations: CasaOccupation[] } {
  if (!data || typeof data !== "object") throw new CasaDataError("invalid-document")
  const record = data as Record<string, unknown>
  if (record.closed === null && record.hours === null && record.capacity === null && record.fixture === true) {
    return { codes: [], occupations: [] }
  }
  if (record.date !== id || !Array.isArray(record.occupations) || !Array.isArray(record.codes)) {
    throw new CasaDataError("invalid-document")
  }
  const occupations: CasaOccupation[] = []
  for (const item of record.occupations) {
    if (!item || typeof item !== "object") throw new CasaDataError("invalid-document")
    const occupation = item as CasaOccupation
    if (!occupation.reservationId || !Array.isArray(occupation.tableIds) || typeof occupation.covers !== "number") {
      throw new CasaDataError("invalid-document")
    }
    occupations.push(occupation)
  }
  return { codes: record.codes.filter((item): item is string => typeof item === "string"), occupations }
}

export {
  assignCasaTables,
  casaConfigChangeConflicts,
  casaReferencePattern,
  casaRequestHash,
  casaPublicReferenceMax,
  casaReservationLimits,
  casaReservationProductionPolicy,
  casaDeferredActions,
  casaSlotOptions,
  casaStatusConsumes,
  casaTransition,
  casaTransitionMatrix,
  claimCasaReference,
  explainCasaSlot,
  formatCasaReference,
  instantInSantiago,
  liveOccupations,
  minutesToClock,
  occupationIsLive,
  parseCasaReservationChange,
  parseCasaReservationRequest,
  readCasaDay,
}
export type { CasaAssignment, CasaAvailabilityReason, CasaOccupation, CasaReservationAction, CasaReservationRequest }
