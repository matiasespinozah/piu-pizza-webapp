import { z } from "zod"

import { casaSettingsSchema } from "@/lib/casa/contracts"
import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId, requireVisitDate } from "@/lib/casa/ids"
import { casaTimeZone, casaWeekdays, clockToMinutes, type CasaWeekday } from "@/lib/casa/time"

/**
 * Topes técnicos, no capacidades del local. Casa no tiene una cifra comercial cargada.
 * Una mesa no pasa de 30 puestos, el mismo techo que ya valida el lector de mesas.
 * Una combinación no pasa de 8 mesas. El cupo de personas no pasa de 100.
 */
const casaOperationLimits = {
  seats: { min: 1, max: 30 },
  party: { min: 1, max: 100 },
  combinationTables: { min: 2, max: 8 },
  covers: { min: 0, max: 500 },
  leadMinutes: { min: 0, max: 10_080 },
  leadDays: { min: 1, max: 365 },
  durationMinutes: { min: 30, max: 360 },
  toleranceMinutes: { min: 0, max: 120 },
  windowsPerDay: 4,
  sortOrder: { min: -1000, max: 10_000 },
  documents: 200,
} as const

const stamp = z.string().datetime()
const fixture = { fixture: z.literal(true), purpose: z.literal("test") }
const documentId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const note = z.string().trim().max(280)

const casaWindowSchema = z
  .object({ opensAt: clock, closesAt: clock })
  .strict()
  .refine((window) => window.opensAt < window.closesAt)

type CasaWindow = z.infer<typeof casaWindowSchema>

function windowsOverlap(windows: readonly CasaWindow[]) {
  const ordered = [...windows].sort((a, b) => a.opensAt.localeCompare(b.opensAt))
  return ordered.some((window, index) => index > 0 && window.opensAt < ordered[index - 1].closesAt)
}

function windowInside(inner: CasaWindow, outer: readonly CasaWindow[]) {
  const start = clockToMinutes(inner.opensAt)
  const end = clockToMinutes(inner.closesAt)
  return outer.some((window) => clockToMinutes(window.opensAt) <= start && clockToMinutes(window.closesAt) >= end)
}

const casaServiceDaySchema = z
  .object({
    closed: z.boolean(),
    service: z.array(casaWindowSchema).max(casaOperationLimits.windowsPerDay),
    reservations: z.array(casaWindowSchema).max(casaOperationLimits.windowsPerDay),
  })
  .strict()
  .superRefine((day, context) => {
    if (day.closed && (day.service.length > 0 || day.reservations.length > 0)) {
      context.addIssue({ code: "custom", message: "closed" })
    }
    if (!day.closed && day.service.length === 0) context.addIssue({ code: "custom", message: "open" })
    if (windowsOverlap(day.service) || windowsOverlap(day.reservations)) {
      context.addIssue({ code: "custom", message: "overlap" })
    }
    if (day.reservations.some((window) => !windowInside(window, day.service))) {
      context.addIssue({ code: "custom", message: "outside" })
    }
  })

const casaWeekSchema = z
  .object({
    mon: casaServiceDaySchema,
    tue: casaServiceDaySchema,
    wed: casaServiceDaySchema,
    thu: casaServiceDaySchema,
    fri: casaServiceDaySchema,
    sat: casaServiceDaySchema,
    sun: casaServiceDaySchema,
  })
  .strict()

type CasaWeek = z.infer<typeof casaWeekSchema>

const nullableInt = (min: number, max: number) => z.number().int().min(min).max(max).nullable()

const casaPoliciesSchema = z
  .object({
    minLeadMinutes: nullableInt(casaOperationLimits.leadMinutes.min, casaOperationLimits.leadMinutes.max),
    maxLeadDays: nullableInt(casaOperationLimits.leadDays.min, casaOperationLimits.leadDays.max),
    durationMinutes: nullableInt(casaOperationLimits.durationMinutes.min, casaOperationLimits.durationMinutes.max),
    slotMinutes: z.union([z.literal(15), z.literal(30), z.literal(60), z.null()]),
    minParty: nullableInt(casaOperationLimits.party.min, casaOperationLimits.party.max),
    maxParty: nullableInt(casaOperationLimits.party.min, casaOperationLimits.party.max),
    toleranceMinutes: nullableInt(casaOperationLimits.toleranceMinutes.min, casaOperationLimits.toleranceMinutes.max),
    confirmation: z.union([z.literal("manual"), z.null()]),
  })
  .strict()
  .superRefine((policies, context) => {
    if (policies.minParty !== null && policies.maxParty !== null && policies.maxParty < policies.minParty) {
      context.addIssue({ code: "custom", message: "party" })
    }
    if (policies.minLeadMinutes !== null && policies.maxLeadDays !== null) {
      if (policies.maxLeadDays * 24 * 60 <= policies.minLeadMinutes) context.addIssue({ code: "custom", message: "lead" })
    }
  })

const casaCapacityPolicySchema = z
  .object({
    operationalCovers: nullableInt(casaOperationLimits.covers.min, casaOperationLimits.covers.max),
    onlineCovers: nullableInt(casaOperationLimits.covers.min, casaOperationLimits.covers.max),
    walkInCovers: nullableInt(casaOperationLimits.covers.min, casaOperationLimits.covers.max),
  })
  .strict()
  .superRefine((capacity, context) => {
    const { operationalCovers, onlineCovers, walkInCovers } = capacity
    if (operationalCovers === null || onlineCovers === null || walkInCovers === null) return
    if (onlineCovers + walkInCovers > operationalCovers) context.addIssue({ code: "custom", message: "capacity" })
  })

const casaPublicNoticeSchema = z
  .object({
    enabled: z.boolean(),
    text: z.string().max(2000),
  })
  .strict()

const casaPublicNoticesSchema = z
  .object({
    full: casaPublicNoticeSchema,
    paused: casaPublicNoticeSchema,
    closedDay: casaPublicNoticeSchema,
    venueClosed: casaPublicNoticeSchema,
  })
  .strict()

const casaOperationsSettingsSchema = z
  .object({
    ...fixture,
    timeZone: z.literal(casaTimeZone),
    configured: z.boolean(),
    availability: z.enum(["off", "ready"]),
    /** Este hito no puede encender las reservas. El registro del local sigue apagado. */
    onlineReservations: z.literal(false),
    week: casaWeekSchema.nullable(),
    policies: casaPoliciesSchema,
    capacity: casaCapacityPolicySchema,
    notices: casaPublicNoticesSchema.optional(),
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()

type CasaOperationsSettings = z.infer<typeof casaOperationsSettingsSchema>
type CasaPolicies = z.infer<typeof casaPoliciesSchema>
type CasaCapacityPolicy = z.infer<typeof casaCapacityPolicySchema>

const casaOperationalZoneSchema = z
  .object({
    ...fixture,
    name: z.string().trim().min(1).max(80),
    description: note.nullable(),
    sortOrder: z.number().int().min(casaOperationLimits.sortOrder.min).max(casaOperationLimits.sortOrder.max),
    status: z.enum(["active", "inactive", "archived"]),
    onlineReservable: z.boolean(),
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()
  .refine((zone) => zone.status === "active" || zone.onlineReservable === false)

const casaOperationalTableSchema = z
  .object({
    ...fixture,
    zoneId: documentId,
    label: z.string().trim().min(1).max(40),
    seatsMin: z.number().int().min(casaOperationLimits.seats.min).max(casaOperationLimits.seats.max),
    seatsMax: z.number().int().min(casaOperationLimits.seats.min).max(casaOperationLimits.seats.max),
    active: z.boolean(),
    onlineReservable: z.boolean(),
    combinable: z.boolean(),
    sortOrder: z.number().int().min(casaOperationLimits.sortOrder.min).max(casaOperationLimits.sortOrder.max),
    notes: note,
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()
  .refine((table) => table.seatsMax >= table.seatsMin)
  .refine((table) => table.active || table.onlineReservable === false)

const casaOperationalCombinationSchema = z
  .object({
    ...fixture,
    zoneId: documentId,
    tableIds: z.array(documentId).min(casaOperationLimits.combinationTables.min).max(casaOperationLimits.combinationTables.max),
    label: z.string().trim().min(1).max(80),
    active: z.boolean(),
    onlineReservable: z.boolean(),
    /**
     * `permanent`: las mesas se cuentan juntas y no se reservan sueltas.
     * `temporary`: se pueden reservar sueltas y, si hace falta, juntas.
     * Si falta el campo, se conserva el comportamiento del Hito 5: permanente.
     */
    binding: z.enum(["permanent", "temporary"]).optional(),
    notes: note,
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()
  .refine((combination) => new Set(combination.tableIds).size === combination.tableIds.length)
  .refine((combination) => combination.active || combination.onlineReservable === false)

const casaExceptionKinds = ["closed", "hours", "early-close", "private", "zone", "table", "capacity"] as const

const casaOperationalExceptionSchema = z
  .object({
    ...fixture,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    kind: z.enum(casaExceptionKinds),
    service: z.array(casaWindowSchema).max(casaOperationLimits.windowsPerDay).nullable(),
    reservations: z.array(casaWindowSchema).max(casaOperationLimits.windowsPerDay).nullable(),
    endsAt: clock.nullable(),
    zoneIds: z.array(documentId).max(40).nullable(),
    tableIds: z.array(documentId).max(casaOperationLimits.documents).nullable(),
    operationalCovers: nullableInt(casaOperationLimits.covers.min, casaOperationLimits.covers.max),
    note,
    active: z.boolean(),
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()
  .superRefine((exception, context) => {
    if (!isCivilDate(exception.date)) context.addIssue({ code: "custom", message: "date" })
    if (exception.kind === "hours") {
      if (!exception.service?.length || !exception.reservations) context.addIssue({ code: "custom", message: "hours" })
      else if (windowsOverlap(exception.service) || windowsOverlap(exception.reservations)) {
        context.addIssue({ code: "custom", message: "overlap" })
      } else if (exception.reservations.some((window) => !windowInside(window, exception.service ?? []))) {
        context.addIssue({ code: "custom", message: "outside" })
      }
    }
    if (exception.kind === "early-close" && !exception.endsAt) context.addIssue({ code: "custom", message: "ends" })
    if (exception.kind === "zone" && !exception.zoneIds?.length) context.addIssue({ code: "custom", message: "zone" })
    if (exception.kind === "table" && !exception.tableIds?.length) context.addIssue({ code: "custom", message: "table" })
    if (exception.kind === "capacity" && exception.operationalCovers === null) {
      context.addIssue({ code: "custom", message: "capacity" })
    }
    if (exception.kind !== "hours" && (exception.service !== null || exception.reservations !== null)) {
      context.addIssue({ code: "custom", message: "hours-only" })
    }
    if (exception.kind !== "early-close" && exception.endsAt !== null) context.addIssue({ code: "custom", message: "ends" })
    if (exception.kind !== "zone" && exception.zoneIds !== null) context.addIssue({ code: "custom", message: "zone" })
    if (exception.kind !== "table" && exception.tableIds !== null) context.addIssue({ code: "custom", message: "table" })
    if (exception.kind !== "capacity" && exception.operationalCovers !== null) {
      context.addIssue({ code: "custom", message: "capacity" })
    }
  })

const casaBlockScopes = ["table", "zone", "venue"] as const

const casaOperationalBlockSchema = z
  .object({
    ...fixture,
    scope: z.enum(casaBlockScopes),
    targetId: documentId.nullable(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startsAt: clock.nullable(),
    endsAt: clock.nullable(),
    reason: z.string().trim().min(1).max(280),
    active: z.boolean(),
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()
  .superRefine((block, context) => {
    if (!isCivilDate(block.date)) context.addIssue({ code: "custom", message: "date" })
    if (block.scope === "venue" && block.targetId !== null) context.addIssue({ code: "custom", message: "target" })
    if (block.scope !== "venue" && block.targetId === null) context.addIssue({ code: "custom", message: "target" })
    const hasStart = block.startsAt !== null
    const hasEnd = block.endsAt !== null
    if (hasStart !== hasEnd) context.addIssue({ code: "custom", message: "clock" })
    if (block.startsAt && block.endsAt && block.startsAt >= block.endsAt) context.addIssue({ code: "custom", message: "midnight" })
  })

type CasaOperationalZone = z.infer<typeof casaOperationalZoneSchema>
type CasaOperationalTable = z.infer<typeof casaOperationalTableSchema>
type CasaOperationalCombination = z.infer<typeof casaOperationalCombinationSchema>
type CasaOperationalException = z.infer<typeof casaOperationalExceptionSchema>
type CasaOperationalBlock = z.infer<typeof casaOperationalBlockSchema>

type CasaOperationsEntity<T> = { id: string; data: T }

type CasaOperationsGraph = {
  zones: CasaOperationsEntity<CasaOperationalZone>[]
  tables: CasaOperationsEntity<CasaOperationalTable>[]
  combinations: CasaOperationsEntity<CasaOperationalCombination>[]
  exceptions: CasaOperationsEntity<CasaOperationalException>[]
  blocks: CasaOperationsEntity<CasaOperationalBlock>[]
  settings: CasaOperationsSettings | null
}

function isCivilDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const probe = new Date(Date.UTC(year, month - 1, day))
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day
}

function parseWith<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new CasaDataError("invalid-document")
  return parsed.data
}

function parseCasaOperationalZone(data: unknown) {
  return parseWith(casaOperationalZoneSchema, data)
}

function parseCasaOperationalTable(data: unknown) {
  const parsed = parseCasaOperationalTableSchema(data)
  requireDocumentId(parsed.zoneId)
  return parsed
}

function parseCasaOperationalTableSchema(data: unknown) {
  return parseWith(casaOperationalTableSchema, data)
}

function parseCasaOperationalCombination(data: unknown) {
  const parsed = parseWith(casaOperationalCombinationSchema, data)
  requireDocumentId(parsed.zoneId)
  for (const tableId of parsed.tableIds) requireDocumentId(tableId)
  return parsed
}

function parseCasaOperationalException(data: unknown) {
  const parsed = parseWith(casaOperationalExceptionSchema, data)
  requireVisitDate(parsed.date)
  for (const zoneId of parsed.zoneIds ?? []) requireDocumentId(zoneId)
  for (const tableId of parsed.tableIds ?? []) requireDocumentId(tableId)
  return parsed
}

function parseCasaOperationalBlock(data: unknown) {
  const parsed = parseWith(casaOperationalBlockSchema, data)
  requireVisitDate(parsed.date)
  if (parsed.targetId !== null) requireDocumentId(parsed.targetId)
  return parsed
}

function parseCasaOperationsSettings(data: unknown) {
  const parsed = parseWith(casaOperationsSettingsSchema, data)
  if (parsed.timeZone !== casaTimeZone) throw new CasaDataError("invalid-document")
  return parsed
}

/** El fixture del Hito 2 declara que no hay configuración. No es un horario ni un error. */
function readCasaOperationsSettings(data: unknown): CasaOperationsSettings | null {
  if (casaSettingsSchema.safeParse(data).success) return null
  return parseCasaOperationsSettings(data)
}

function policiesAreComplete(policies: CasaPolicies) {
  return (
    policies.minLeadMinutes !== null &&
    policies.maxLeadDays !== null &&
    policies.durationMinutes !== null &&
    policies.slotMinutes !== null &&
    policies.minParty !== null &&
    policies.maxParty !== null &&
    policies.toleranceMinutes !== null &&
    policies.confirmation !== null
  )
}

function capacityIsComplete(capacity: CasaCapacityPolicy) {
  return capacity.operationalCovers !== null && capacity.onlineCovers !== null && capacity.walkInCovers !== null
}

function closedCasaDay() {
  return { closed: true, service: [], reservations: [] }
}

export {
  capacityIsComplete,
  casaBlockScopes,
  casaExceptionKinds,
  casaOperationLimits,
  casaOperationalBlockSchema,
  casaOperationalCombinationSchema,
  casaOperationalExceptionSchema,
  casaOperationalTableSchema,
  casaOperationalZoneSchema,
  casaOperationsSettingsSchema,
  casaWeekdays,
  closedCasaDay,
  parseCasaOperationalBlock,
  parseCasaOperationalCombination,
  parseCasaOperationalException,
  parseCasaOperationalTable,
  parseCasaOperationalZone,
  parseCasaOperationsSettings,
  policiesAreComplete,
  readCasaOperationsSettings,
  windowInside,
  windowsOverlap,
}
export type {
  CasaCapacityPolicy,
  CasaOperationalBlock,
  CasaOperationalCombination,
  CasaOperationalException,
  CasaOperationalTable,
  CasaOperationalZone,
  CasaOperationsEntity,
  CasaOperationsGraph,
  CasaOperationsSettings,
  CasaPolicies,
  CasaWeek,
  CasaWeekday,
  CasaWindow,
}
