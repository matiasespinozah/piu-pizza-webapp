import { z } from "zod"

import type { ReservationStatus } from "@/lib/reservations/types"

import { CasaDataError } from "@/lib/casa/errors"
import type { CasaCollection } from "@/lib/casa/locations"

/**
 * Los estados coinciden con los de Restaurant porque el ciclo de una reserva es el mismo.
 * La zona no: Casa no hereda `salon` ni `terrace`.
 */
const casaReservationStatuses = [
  "pending",
  "confirmed",
  "rejected",
  "reschedule_requested",
  "cancelled",
  "arrived",
  "completed",
] as const

type CasaReservationStatus = (typeof casaReservationStatuses)[number]
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const casaStatusMatchesRestaurant: Exact<CasaReservationStatus, ReservationStatus> = true

const visitDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const clock = z.string().regex(/^\d{2}:\d{2}$/)
const zoneId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)
const fixture = { fixture: z.literal(true), purpose: z.literal("test") }

const casaReservationSchema = z
  .object({
    ...fixture,
    date: visitDate,
    preferredTime: clock,
    partySize: z.number().int().positive().max(100),
    zoneId,
    customerName: z.string().trim().min(2).max(80),
    customerPhone: z.string().trim().min(8).max(20),
    notes: z.string().trim().max(280),
    status: z.enum(casaReservationStatuses),
  })
  .strict()

const casaDaySchema = z
  .object({
    ...fixture,
    date: visitDate,
    closed: z.null(),
    hours: z.null(),
    capacity: z.null(),
  })
  .strict()

const casaHoldSchema = z
  .object({
    ...fixture,
    date: visitDate,
    zoneId,
    covers: z.number().int().nonnegative(),
  })
  .strict()

const casaAccessSchema = z
  .object({
    ...fixture,
    reservationId: zoneId,
    tokenHash: z.string().regex(/^[a-f0-9]{32,128}$/),
  })
  .strict()

const casaRateSchema = z
  .object({
    ...fixture,
    hits: z.number().int().nonnegative(),
  })
  .strict()

const casaZoneSchema = z
  .object({
    ...fixture,
    name: z.string().trim().min(1).max(80),
    sortOrder: z.number().int(),
    active: z.literal(false),
  })
  .strict()

const casaTableSchema = z
  .object({
    ...fixture,
    zoneId,
    label: z.string().trim().min(1).max(40),
    seats: z.null(),
    blocked: z.literal(true),
  })
  .strict()

const casaCategorySchema = z
  .object({
    ...fixture,
    slug: zoneId,
    name: z.string().trim().min(1).max(80),
    sortOrder: z.number().int(),
    isVisible: z.literal(false),
  })
  .strict()

const casaProductSchema = z
  .object({
    ...fixture,
    categoryId: zoneId,
    name: z.string().trim().min(1).max(80),
    priceClp: z.null(),
    isVisible: z.literal(false),
  })
  .strict()

/** La única configuración válida en este hito es la ausencia explícita de configuración. */
const casaSettingsSchema = z
  .object({
    ...fixture,
    timeZone: z.literal("America/Santiago"),
    configured: z.literal(false),
    maxParty: z.null(),
    week: z.null(),
    zones: z.null(),
    notifications: z.null(),
  })
  .strict()

const casaCatalogSchema = z
  .object({
    ...fixture,
    configured: z.literal(false),
    categories: z.null(),
    products: z.null(),
  })
  .strict()

const casaMetricSchema = z.object({ ...fixture, total: z.literal(0) }).strict()
const casaMailSchema = z
  .object({
    ...fixture,
    reservationId: zoneId,
    template: z.enum(["received", "confirmed"]),
    sent: z.literal(false),
  })
  .strict()
const casaNoticeSchema = z.object({ ...fixture, reservationId: zoneId, read: z.literal(false) }).strict()
const casaSystemSchema = z
  .object({
    ...fixture,
    leaseUntil: z.union([z.string().datetime(), z.null()]).optional(),
    updatedAt: z.string().datetime().optional(),
  })
  .strict()
const casaAuditSchema = z
  .object({
    ...fixture,
    action: z.string().trim().min(1).max(80),
    at: z.string().datetime(),
  })
  .strict()

const casaSessionRevocationSchema = z
  .object({
    ...fixture,
    uid: z.string().min(1).max(128),
    revokedAt: z.string().datetime(),
  })
  .strict()

const casaSessionBindingSchema = z
  .object({
    ...fixture,
    uid: z.string().min(1).max(128),
    cookieFingerprint: z.string().length(40),
    createdAt: z.string().datetime(),
  })
  .strict()

/**
 * Estos tres contratos solo sirven para el fixture vacío del Hito 2.
 * Una combinación, un bloqueo o una excepción de operación no pasa por aquí:
 * los escribe `src/server/casa/operations/` con su propio esquema.
 */
const casaCombinationFixtureSchema = z
  .object({
    ...fixture,
    zoneId,
    tableIds: z.array(zoneId).max(0),
    active: z.literal(false),
  })
  .strict()

const casaBlockFixtureSchema = z
  .object({
    ...fixture,
    scope: z.literal("venue"),
    date: visitDate,
    active: z.literal(false),
  })
  .strict()

const casaExceptionFixtureSchema = z
  .object({
    ...fixture,
    date: visitDate,
    kind: z.literal("closed"),
    active: z.literal(false),
  })
  .strict()

const casaCoordinationFixtureSchema = z
  .object({
    ...fixture,
    revision: z.literal(0),
  })
  .strict()

const casaIdempotencyFixtureSchema = z
  .object({
    ...fixture,
    requestHash: z.string().max(0),
  })
  .strict()

const casaCodeFixtureSchema = z
  .object({
    ...fixture,
    reservationId: z.string().max(0),
  })
  .strict()

const casaMembershipFixtureSchema = z
  .object({
    ...fixture,
    uid: z.string().max(0),
    status: z.literal("revoked"),
    revision: z.literal(0),
  })
  .strict()

const casaInvitationFixtureSchema = z
  .object({
    ...fixture,
    email: z.string().max(0),
    status: z.literal("revoked"),
  })
  .strict()

const casaFixtureSchemas = {
  reservations: casaReservationSchema,
  reservationDays: casaDaySchema,
  reservationHolds: casaHoldSchema,
  reservationAccess: casaAccessSchema,
  reservationRate: casaRateSchema,
  reservationStatusRate: casaRateSchema,
  reservationIdempotency: casaIdempotencyFixtureSchema,
  reservationCodes: casaCodeFixtureSchema,
  coordination: casaCoordinationFixtureSchema,
  memberships: casaMembershipFixtureSchema,
  invitations: casaInvitationFixtureSchema,
  tables: casaTableSchema,
  zones: casaZoneSchema,
  combinations: casaCombinationFixtureSchema,
  blocks: casaBlockFixtureSchema,
  exceptions: casaExceptionFixtureSchema,
  categories: casaCategorySchema,
  products: casaProductSchema,
  settings: casaSettingsSchema,
  catalog: casaCatalogSchema,
  metricsDays: casaMetricSchema,
  metricsCarta: casaMetricSchema,
  reservationMail: casaMailSchema,
  staffNotifications: casaNoticeSchema,
  auditLogs: casaAuditSchema,
  sessionRevocations: casaSessionRevocationSchema,
  sessionBindings: casaSessionBindingSchema,
  system: casaSystemSchema,
} satisfies Record<CasaCollection, z.ZodType>

function parseCasaFixture(collection: CasaCollection, data: unknown) {
  const schema = casaFixtureSchemas[collection]
  if (!schema) throw new CasaDataError("unknown-collection")
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new CasaDataError("invalid-document")
  return parsed.data
}

export {
  casaCatalogSchema,
  casaFixtureSchemas,
  casaReservationSchema,
  casaReservationStatuses,
  casaSettingsSchema,
  casaStatusMatchesRestaurant,
  parseCasaFixture,
}
export type { CasaReservationStatus }
