import "server-only"

import { z } from "zod"

import type { StaffSession } from "@/lib/auth/roles"
import { collections, settingsDocId } from "@/lib/firebase/model"
import { firebaseDataAccessEnabled } from "@/lib/firebase/access"
import type { HoldBooking } from "@/lib/reservations/capacity"
import { dayWriteFields, emptyDay, readDayOverride, type DayOverride } from "@/lib/reservations/day-policy"
import {
  applyFloorSection,
  criticalFingerprint,
  defaultOperationRules,
  type FloorSection,
  operationsDocument,
  readinessIssues,
  readOperationRules,
  type OperationRules,
} from "@/lib/reservations/operations"
import { clockFromWeek } from "@/lib/reservations/schedule"
import type { ReservationZone } from "@/lib/reservations/types"
import { assertStaff } from "@/server/auth/authorization"
import { assertFirebaseDataEnabled } from "@/server/firebase/guard"
import { getDb } from "@/server/firebase/firestore"

const floorRoles = ["superadmin", "admin"] as const
const isoDate = /^\d{4}-\d{2}-\d{2}$/

class FloorError extends Error {
  readonly status: number
  readonly issues: string[]

  constructor(status: number, message: string, issues: string[] = []) {
    super(message)
    this.name = "FloorError"
    this.status = status
    this.issues = issues
  }
}

const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/

const sectorInput = z
  .object({
    total: z.number().int().min(0).max(40),
    web: z.number().int().min(0).max(200),
  })
  .strict()

const dayServiceInput = z
  .object({
    open: z.boolean(),
    opensAt: z.string().regex(hhmm),
    closesAt: z.string().regex(hhmm),
    lastSeatingTime: z.string().regex(hhmm).nullable(),
  })
  .strict()

const rulesInput = z
  .object({
    serviceMinutes: z.number().int().min(30).max(300),
    receptionPaused: z.boolean(),
    receptionNotice: z.enum(["full", "paused", "closedDay", "venueClosed"]).optional(),
    fullNotice: z.string().trim().min(8).max(400),
    pausedNotice: z.string().trim().min(8).max(400).optional(),
    closedDayNotice: z.string().trim().min(8).max(400).optional(),
    venueClosedNotice: z.string().trim().min(8).max(400).optional(),
    sectors: z.object({ salon: sectorInput, terrace: sectorInput }).strict(),
    maxParty: z
      .object({
        salon: z.number().int().min(1).max(40),
        terrace: z.number().int().min(1).max(40),
      })
      .strict()
      .optional(),
    week: z
      .object({
        mon: dayServiceInput,
        tue: dayServiceInput,
        wed: dayServiceInput,
        thu: dayServiceInput,
        fri: dayServiceInput,
        sat: dayServiceInput,
        sun: dayServiceInput,
      })
      .strict(),
  })
  .strict()

const dayCapInput = z
  .object({
    mode: z.enum(["inherit", "none", "capped"]),
    max: z.number().int().nullable(),
  })
  .strict()

const dayInput = z
  .object({
    date: z.string().regex(isoDate),
    closed: z.boolean(),
    full: z.boolean(),
    hours: z.object({ opensAt: z.string(), closesAt: z.string() }).strict().nullable(),
    lastSeatingTime: z.string().nullable(),
    daily: dayCapInput,
    slot: dayCapInput,
    notice: z.string().trim().max(400).nullable(),
  })
  .strict()

async function getOperationRules(): Promise<OperationRules> {
  if (!firebaseDataAccessEnabled()) return defaultOperationRules()
  const snap = await getDb().collection(collections.restaurantSettings).doc(settingsDocId).get()
  return readOperationRules(snap.data()) ?? defaultOperationRules()
}

async function getDayOverride(date: string): Promise<DayOverride> {
  if (!firebaseDataAccessEnabled() || !isoDate.test(date)) return emptyDay(date || "1970-01-01")
  const snap = await getDb().collection(collections.reservationDays).doc(date).get()
  if (!snap.exists) return emptyDay(date)
  return readDayOverride(snap.data(), date) ?? { ...emptyDay(date), closed: true }
}

async function readFloor(session: StaffSession | null, date: string) {
  assertStaff(session, floorRoles)
  if (!firebaseDataAccessEnabled()) return null
  if (!isoDate.test(date)) throw new FloorError(400, "Esa fecha no es válida.")
  const db = getDb()
  const [rules, salon, terrace, pending, day] = await Promise.all([
    getOperationRules(),
    db.collection(collections.reservationHolds).doc(`${date}_salon`).get(),
    db.collection(collections.reservationHolds).doc(`${date}_terrace`).get(),
    db.collection(collections.reservations).where("date", "==", date).limit(50).get(),
    getDayOverride(date),
  ])
  const bookings = [
    ...bookingsOf(salon.data() as Record<string, unknown> | undefined, "salon"),
    ...bookingsOf(terrace.data() as Record<string, unknown> | undefined, "terrace"),
  ]
  const peopleByReservation = new Map<string, number>()
  for (const doc of pending.docs) {
    const status = doc.get("status")
    if (status !== "confirmed" && status !== "arrived") continue
    const partySize = doc.get("partySize")
    if (typeof partySize === "number" && Number.isInteger(partySize) && partySize > 0) peopleByReservation.set(doc.id, partySize)
  }
  for (const booking of bookings) {
    const people = peopleByReservation.get(booking.id)
    if (people) booking.slots = people
  }
  const pendingCount = pending.docs.filter((item) => item.get("status") === "pending").length
  const confirmedCount = pending.docs.filter((item) => item.get("status") === "confirmed").length
  return { rules, bookings, pendingCount, confirmedCount, pendingTruncated: pending.size === 50, day }
}

const demandLimit = 200
const comingStatuses = new Set(["pending", "confirmed", "arrived", "reschedule_requested", "completed"])

async function readDayDemand(session: StaffSession | null, date: string) {
  assertStaff(session, floorRoles)
  if (!firebaseDataAccessEnabled() || !isoDate.test(date)) return null
  const snap = await getDb().collection(collections.reservations).where("date", "==", date).limit(demandLimit).get()
  const visits: { zone: ReservationZone; time: string; partySize: number }[] = []
  for (const doc of snap.docs) {
    const status = doc.get("status")
    if (typeof status !== "string" || !comingStatuses.has(status)) continue
    const zone = doc.get("preferredZone")
    const time = doc.get("preferredTime")
    const partySize = doc.get("partySize")
    if (zone !== "salon" && zone !== "terrace") continue
    if (typeof time !== "string" || !/^\d{2}:\d{2}$/.test(time)) continue
    const people = typeof partySize === "number" && Number.isInteger(partySize) && partySize > 0 ? partySize : 0
    visits.push({ zone, time, partySize: people })
  }
  return { visits, truncated: snap.size === demandLimit }
}

const floorSectionInput = z.enum(["hours", "rules", "zones", "messages", "reception"])

async function saveFloor(session: StaffSession | null, input: unknown, sectionInput?: unknown) {
  const actor = assertStaff(session, floorRoles)
  assertFirebaseDataEnabled()
  const parsed = rulesInput.safeParse(input)
  if (!parsed.success) throw new FloorError(400, "Revisa las mesas y los horarios. Hay un dato vacío o fuera de rango.")
  const sectionParsed = sectionInput == null ? null : floorSectionInput.safeParse(sectionInput)
  if (sectionParsed && !sectionParsed.success) throw new FloorError(400, "Esa sección no se puede guardar.")
  const section: FloorSection | null = sectionParsed?.success ? sectionParsed.data : null
  for (const day of Object.values(parsed.data.week)) {
    if (day.opensAt >= day.closesAt) throw new FloorError(400, "La apertura tiene que ser anterior al cierre.")
    if (day.open && day.lastSeatingTime && (day.lastSeatingTime < day.opensAt || day.lastSeatingTime >= day.closesAt)) {
      throw new FloorError(400, "La última reserva tiene que quedar entre la apertura y el cierre.")
    }
  }
  const db = getDb()
  const ref = db.collection(collections.restaurantSettings).doc(settingsDocId)
  const current = await ref.get()
  if (current.exists && !readOperationRules(current.data())) {
    throw new FloorError(409, "La configuración guardada no se pudo leer. No se sobrescribió.")
  }
  const stored = readOperationRules(current.data()) ?? defaultOperationRules()
  const incoming: OperationRules = {
    ...stored,
    serviceMinutes: parsed.data.serviceMinutes,
    receptionPaused: parsed.data.receptionPaused,
    receptionNotice: parsed.data.receptionNotice ?? stored.receptionNotice,
    sectors: parsed.data.sectors,
    maxParty: parsed.data.maxParty ?? stored.maxParty,
    week: parsed.data.week,
    clock: clockFromWeek(parsed.data.week, stored.clock),
    notices: {
      full: { enabled: true, text: parsed.data.fullNotice },
      paused: { enabled: true, text: parsed.data.pausedNotice ?? stored.notices.paused.text },
      closedDay: { enabled: true, text: parsed.data.closedDayNotice ?? stored.notices.closedDay.text },
      venueClosed: { enabled: true, text: parsed.data.venueClosedNotice ?? stored.notices.venueClosed.text },
    },
    tables: stored.tables,
  }
  const rules = section ? applyFloorSection(stored, incoming, section) : incoming
  if (section === "hours") rules.clock = clockFromWeek(rules.week, stored.clock)
  if (section && section !== "hours") rules.clock = stored.clock
  rules.validatedFingerprint = stored.validatedFingerprint
  rules.productionReady = stored.validatedFingerprint === criticalFingerprint(rules)
  rules.updatedBy = actor.displayName || actor.email || "Personal"
  rules.updatedAt = new Date().toISOString()
  const document = operationsDocument(rules)
  const batch = db.batch()
  batch.set(ref, document)
  batch.set(
    db.collection(collections.auditLogs).doc(),
    auditEntry(actor, "operations.save", settingsPath(), "Guardó cupos, horario o duración. Las reservas ya confirmadas no se cancelan."),
  )
  await batch.commit()
  return rules
}

async function enableFloor(session: StaffSession | null) {
  const actor = assertStaff(session, ["superadmin"])
  assertFirebaseDataEnabled()
  const db = getDb()
  const ref = db.collection(collections.restaurantSettings).doc(settingsDocId)
  const current = await ref.get()
  const rules = readOperationRules(current.data()) ?? defaultOperationRules()
  const issues = readinessIssues(rules)
  if (issues.length > 0) throw new FloorError(422, "Falta información para habilitar la configuración.", issues)
  rules.validatedFingerprint = criticalFingerprint(rules)
  rules.productionReady = true
  rules.updatedBy = actor.displayName || actor.email || "Personal"
  rules.updatedAt = new Date().toISOString()
  const document = operationsDocument(rules)
  if (!document.productionReady) throw new FloorError(422, "La configuración no quedó validada.")
  const batch = db.batch()
  batch.set(ref, document)
  batch.set(
    db.collection(collections.auditLogs).doc(),
    auditEntry(actor, "operations.enable", settingsPath(), "Habilitó la configuración para confirmar. La recepción pública no se encendió."),
  )
  await batch.commit()
  return rules
}

async function saveDay(session: StaffSession | null, input: unknown) {
  const actor = assertStaff(session, floorRoles)
  assertFirebaseDataEnabled()
  const parsed = dayInput.safeParse(dayWriteFields(input))
  if (!parsed.success) throw new FloorError(400, "Revisa el día. Hay un dato vacío o fuera de rango.")
  if (parsed.data.closed && parsed.data.full) {
    throw new FloorError(400, "Un día se cierra o se marca completo, no las dos cosas.")
  }
  const day = readDayOverride(
    {
      ...parsed.data,
      notice: parsed.data.notice,
      updatedBy: actor.displayName || actor.email || "Personal",
      updatedAt: new Date().toISOString(),
    },
    parsed.data.date,
  )
  if (!day) throw new FloorError(400, "Revisa el día. Hay un dato vacío o fuera de rango.")
  const db = getDb()
  const ref = db.collection(collections.reservationDays).doc(day.date)
  const batch = db.batch()
  if (!day.closed && !day.full && !day.hours && !day.notice && day.daily.mode === "inherit" && day.slot.mode === "inherit") {
    batch.delete(ref)
  } else {
    batch.set(ref, day)
  }
  batch.set(
    db.collection(collections.auditLogs).doc(),
    auditEntry(actor, "operations.day", `${collections.reservationDays}/${day.date}`, `Actualizó la disponibilidad del ${day.date}. No canceló reservas.`),
  )
  await batch.commit()
  return day
}

function settingsPath() {
  return `${collections.restaurantSettings}/${settingsDocId}`
}

function auditEntry(actor: StaffSession, action: string, targetPath: string, summary: string) {
  return {
    actorUid: actor.uid,
    action,
    targetPath,
    summary: summary.slice(0, 280),
    at: new Date().toISOString(),
  }
}

function bookingsOf(data: Record<string, unknown> | undefined, zone: ReservationZone): (HoldBooking & { id: string })[] {
  const raw = data?.bookings
  if (!raw || typeof raw !== "object") return []
  return Object.entries(raw as Record<string, { tableIds?: string[]; startMin?: number; endMin?: number; slots?: number }>).flatMap(
    ([id, booking]) => {
      if (!booking || !Array.isArray(booking.tableIds) || typeof booking.startMin !== "number" || typeof booking.endMin !== "number") {
        return []
      }
      const slots = typeof booking.slots === "number" && Number.isInteger(booking.slots) && booking.slots > 0 ? booking.slots : undefined
      return [{ id, tableIds: booking.tableIds, startMin: booking.startMin, endMin: booking.endMin, zone, slots }]
    },
  )
}

export { FloorError, enableFloor, getDayOverride, getOperationRules, readDayDemand, readFloor, saveDay, saveFloor }
