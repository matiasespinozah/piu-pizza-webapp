import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"

import { CasaDataError } from "@/lib/casa/errors"
import { closedCasaDay } from "@/lib/casa/operations"
import { casaReservationEmulatorEnabled, casaReservationPreviewEnabled } from "@/lib/casa/reservation-preview"
import {
  casaDeferredActions,
  casaReferencePattern,
  casaTransitionMatrix,
  claimCasaReference,
  explainCasaSlot,
  formatCasaReference,
  instantInSantiago,
  parseCasaReservationRequest,
} from "@/lib/casa/reservations"
import { santiagoParts } from "@/lib/casa/time"
import { assertCasaReadyForOperations } from "@/lib/casa/state"

const stamp = "2026-12-01T12:00:00.000Z"
const now = new Date(stamp)

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

function mark(data) {
  return { fixture: true, purpose: "test", createdAt: stamp, updatedAt: stamp, ...data }
}

function openDay() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function week() {
  return { mon: openDay(), tue: openDay(), wed: openDay(), thu: openDay(), fri: openDay(), sat: openDay(), sun: closedCasaDay() }
}

function table(id, overrides = {}) {
  return {
    id,
    data: mark({
      zoneId: "prueba-zona",
      label: id,
      seatsMin: 2,
      seatsMax: 4,
      active: true,
      onlineReservable: true,
      combinable: true,
      sortOrder: 1,
      notes: "",
      ...overrides,
    }),
  }
}

function graph(overrides = {}) {
  return {
    zones: [
      {
        id: "prueba-zona",
        data: mark({ name: "Prueba", description: null, sortOrder: 1, status: "active", onlineReservable: true }),
      },
    ],
    tables: [table("mesa-a")],
    combinations: [],
    exceptions: [],
    blocks: [],
    settings: mark({
      timeZone: "America/Santiago",
      configured: true,
      availability: "ready",
      onlineReservations: false,
      week: week(),
      policies: {
        minLeadMinutes: 0,
        maxLeadDays: 30,
        durationMinutes: 60,
        slotMinutes: 30,
        minParty: 1,
        maxParty: 8,
        toleranceMinutes: 15,
        confirmation: "manual",
      },
      capacity: { operationalCovers: 8, onlineCovers: 6, walkInCovers: 2 },
    }),
    ...overrides,
  }
}

function ask(source, request = {}, occupations = [], drill = true) {
  return explainCasaSlot({
    graph: source,
    occupations,
    request: { date: "2026-12-01", time: "18:00", partySize: 2, zoneId: "prueba-zona", ...request },
    now,
    branchDisabled: true,
    drill,
  })
}

function occupation(overrides = {}) {
  return {
    reservationId: "previa",
    tableIds: ["mesa-a"],
    zoneId: "prueba-zona",
    date: "2026-12-01",
    startMin: 18 * 60,
    endMin: 19 * 60,
    covers: 2,
    consuming: true,
    kind: "reservation",
    expiresAt: null,
    ...overrides,
  }
}

test("la disponibilidad de Casa distingue cierre, cupo, mesa, hold y horario", () => {
  assert.equal(ask(graph({ settings: null })).reason, "unconfigured")
  assert.equal(ask(graph(), {}, [], false).reason, "disabled")
  assert.equal(ask(graph(), { date: "2026-12-06" }).reason, "closed")
  const special = graph()
  special.exceptions = [
    {
      id: "especial",
      data: mark({
        date: "2026-12-01",
        kind: "hours",
        service: [{ opensAt: "19:00", closesAt: "21:00" }],
        reservations: [{ opensAt: "19:00", closesAt: "21:00" }],
        endsAt: null,
        zoneIds: null,
        tableIds: null,
        operationalCovers: null,
        note: "Dato de prueba.",
        active: true,
      }),
    },
  ]
  assert.equal(ask(special).reason, "outside")
  const distant = graph()
  distant.settings = { ...distant.settings, policies: { ...distant.settings.policies, minLeadMinutes: 24 * 60 } }
  assert.equal(ask(distant).reason, "lead")
  assert.equal(ask(graph(), { time: "17:00" }).reason, "outside")
  assert.equal(ask(graph(), { time: "20:30" }).reason, "duration")
  const closedZone = graph()
  closedZone.zones = [{ id: "prueba-zona", data: mark({ name: "Prueba", description: null, sortOrder: 1, status: "inactive", onlineReservable: false }) }]
  assert.equal(ask(closedZone).reason, "zone")
  assert.equal(ask(graph({ tables: [table("mesa-a", { active: false, onlineReservable: false })] })).reason, "table")
  const blockedTable = graph()
  blockedTable.blocks = [
    {
      id: "mesa",
      data: mark({ scope: "table", targetId: "mesa-a", date: "2026-12-01", startsAt: null, endsAt: null, reason: "Dato de prueba.", active: true }),
    },
  ]
  assert.equal(ask(blockedTable).reason, "blocked")
  const blockedZone = graph()
  blockedZone.blocks = [
    {
      id: "zona",
      data: mark({ scope: "zone", targetId: "prueba-zona", date: "2026-12-01", startsAt: null, endsAt: null, reason: "Dato de prueba.", active: true }),
    },
  ]
  assert.equal(ask(blockedZone).reason, "blocked")
  const blockedVenue = graph()
  blockedVenue.blocks = [
    {
      id: "local",
      data: mark({ scope: "venue", targetId: null, date: "2026-12-01", startsAt: null, endsAt: null, reason: "Dato de prueba.", active: true }),
    },
  ]
  assert.equal(ask(blockedVenue).reason, "blocked")
  assert.equal(ask(graph(), { partySize: 9 }).reason, "capacity")
  assert.equal(ask(graph({ tables: [table("mesa-a", { seatsMin: 6, seatsMax: 8 })] }), { partySize: 2 }).reason, "table")
  const joined = graph({
    tables: [table("mesa-a"), table("mesa-b")],
    combinations: [
      {
        id: "junta",
        data: mark({
          zoneId: "prueba-zona",
          tableIds: ["mesa-a", "mesa-b"],
          label: "Prueba junta",
          active: true,
          onlineReservable: true,
          binding: "temporary",
          notes: "",
        }),
      },
    ],
  })
  assert.equal(ask(joined, { partySize: 6 }).ok, true)
  assert.deepEqual(ask(joined, { partySize: 6 }).assignment.tableIds, ["mesa-a", "mesa-b"])
  assert.equal(ask(joined, { partySize: 6 }, [occupation({ tableIds: ["mesa-a"] })]).ok, false)
  const tight = graph()
  tight.settings = { ...tight.settings, capacity: { operationalCovers: 4, onlineCovers: 2, walkInCovers: 0 } }
  assert.equal(ask(tight, { partySize: 4 }).reason, "online")
  const walkIn = graph()
  walkIn.settings = { ...walkIn.settings, capacity: { operationalCovers: 6, onlineCovers: 2, walkInCovers: 4 } }
  assert.equal(ask(walkIn, { partySize: 4 }).reason, "walk-in")
  assert.equal(ask(graph(), {}, [occupation({ endMin: 19 * 60 + 30 })]).reason, "overlap")
  assert.equal(ask(graph(), { time: "19:00" }, [occupation({ endMin: 19 * 60 })]).ok, true)
  const until = new Date(now.getTime() + 60 * 60_000).toISOString()
  assert.equal(ask(graph(), {}, [occupation({ kind: "hold", expiresAt: until })]).reason, "overlap")
  assert.equal(ask(graph(), {}, [occupation({ kind: "hold", expiresAt: "2026-12-01T11:00:00.000Z" })]).ok, true)
  assert.equal(ask(graph(), {}, [occupation({ consuming: false })]).ok, true)
  assert.equal(formatCasaReference(21), "CASA-0021")
  assert.equal(formatCasaReference(9999), "CASA-9999")
  assert.equal(formatCasaReference(10000), "CASA-10000")
  assert.equal(formatCasaReference(1_000_000), null)
  assert.equal(casaReferencePattern().test("PIU-0021"), false)
  assert.throws(() => parseCasaReservationRequest({ idempotencyKey: "../salon", date: "2026-12-01", time: "18:00", partySize: 2, zoneId: "prueba-zona", customerName: "Ana Prueba", customerPhone: "+56911111111", customerEmail: "", notes: "" }), CasaDataError)
  assert.equal(instantInSantiago("2026-12-01", 18 * 60) instanceof Date, true)
  assert.throws(() => assertCasaReadyForOperations(), (error) => error.code === "disabled")
  const summer = instantInSantiago("2026-01-15", 18 * 60)
  const winter = instantInSantiago("2026-07-15", 18 * 60)
  assert.equal(santiagoParts(summer).iso, "2026-01-15")
  assert.equal(santiagoParts(summer).minutes, 18 * 60)
  assert.equal(santiagoParts(winter).iso, "2026-07-15")
  assert.equal(santiagoParts(winter).minutes, 18 * 60)
  assert.equal(instantInSantiago("2026-01-15", 24 * 60), null)
  const full = new Set(Array.from({ length: 10000 }, (_, value) => formatCasaReference(value)))
  assert.equal(claimCasaReference(full, () => 21), null)
  const matrix = casaTransitionMatrix()
  const completed = matrix.find((row) => row.status === "completed")
  const pending = matrix.find((row) => row.status === "pending")
  const cancelled = matrix.find((row) => row.status === "cancelled")
  assert.equal(completed.consumes, false)
  assert.equal(completed.terminal, true)
  assert.equal(pending.actions.confirm, "confirmed")
  assert.equal(pending.consumes, true)
  assert.equal(cancelled.terminal, false)
  assert.equal(cancelled.actions.restore, "pending")
  assert.equal(cancelled.consumes, false)
  assert.deepEqual(casaDeferredActions, [])
})

test("la preview de reservas nace apagada y el motor no importa el servicio de Restaurant", () => {
  assert.equal(casaReservationPreviewEnabled({ NODE_ENV: "production", PIU_CASA_PREVIEW: "on", PIU_CASA_RESERVATIONS_FIXTURE: "on" }), false)
  assert.equal(casaReservationPreviewEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on" }), false)
  assert.equal(casaReservationPreviewEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on", PIU_CASA_RESERVATIONS_FIXTURE: "on" }), true)
  assert.equal(casaReservationEmulatorEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on", PIU_CASA_RESERVATIONS_EMULATOR: "on" }), true)
  assert.equal(casaReservationEmulatorEnabled({ NODE_ENV: "production", PIU_CASA_PREVIEW: "on", PIU_CASA_RESERVATIONS_EMULATOR: "on" }), false)
  assert.equal(casaReservationPreviewEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on", PIU_CASA_RESERVATIONS_FIXTURE: "on", PIU_CASA_RESERVATIONS_EMULATOR: "on" }), false)
  assert.equal(text("src/lib/casa/reservations.ts").includes("holdMinutes"), false)
  assert.equal(text("src/components/casa/casa-reservation-live.tsx").includes("@/server"), false)
  assert.equal(text("src/components/casa/casa-reservation-live.tsx").includes("CASA-DEMO"), false)
  assert.equal(text("src/app/casa/reservas/page.tsx").includes("searchParams"), false)
  const source = text("src/server/casa/reservations/service.ts") + text("src/lib/casa/reservations.ts")
  assert.equal(source.includes("restaurantSettings"), false)
  assert.equal(source.includes("@/server/reservations"), false)
  assert.equal(source.includes("defaultWeek"), false)
  assert.match(text("src/server/casa/reservations/service.ts"), /collection\("branches"\)|casaDocumentRef/)
  assert.equal(text("src/app/casa/reservas/page.tsx").includes("@/server/"), false)
  assert.equal(text("src/app/casa/reservas/estado/page.tsx").includes('href="/reservas/estado"'), false)
  const blocked = spawnSync(
    process.execPath,
    [
      "--import",
      "./tests/register-alias.mjs",
      "--input-type=module",
      "-e",
      `import { drillCasaReservation } from "./src/server/casa/reservations/service.ts"
       drillCasaReservation({ idempotencyKey: "fuera", date: "2026-12-01", time: "18:00", partySize: 2, zoneId: "prueba-zona", customerName: "Ana Prueba", customerPhone: "+56911111111", customerEmail: "", notes: "" }, new Date(), "fuera")
         .then(() => process.exit(2))
         .catch((error) => process.exit(error.code === "production-blocked" ? 0 : 1))`,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        FIRESTORE_EMULATOR_HOST: "",
        FIREBASE_AUTH_EMULATOR_HOST: "",
        GCLOUD_PROJECT: "",
        GOOGLE_CLOUD_PROJECT: "",
        GOOGLE_APPLICATION_CREDENTIALS: "",
        PIU_FIREBASE_DATA: "",
      },
    },
  )
  assert.equal(blocked.status, 0)
  const demo = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--import", "./tests/register-alias.mjs", "src/server/casa/reservations/demo-server.ts"],
    {
      encoding: "utf8",
      timeout: 15000,
      env: {
        ...process.env,
        NODE_ENV: "production",
        PIU_CASA_PREVIEW: "on",
        PIU_CASA_RESERVATIONS_EMULATOR: "on",
        PIU_FIREBASE_DATA: "on",
        FIRESTORE_EMULATOR_HOST: "",
        FIREBASE_AUTH_EMULATOR_HOST: "",
        GCLOUD_PROJECT: "piu-pizza-cl",
        GOOGLE_CLOUD_PROJECT: "piu-pizza-cl",
        GOOGLE_APPLICATION_CREDENTIALS: "",
      },
    },
  )
  assert.notEqual(demo.status, 0)
})
