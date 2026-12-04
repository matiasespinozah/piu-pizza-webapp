import { spawnSync } from "node:child_process"
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { CasaDataError } from "@/lib/casa/errors"
import {
  closedCasaDay,
  parseCasaOperationalCombination,
  parseCasaOperationalTable,
  parseCasaOperationalZone,
  parseCasaOperationsSettings,
} from "@/lib/casa/operations"
import { assessCasaOperations, casaPhysicalCovers, resolveCasaDay, validateCasaOperations } from "@/lib/casa/operations-rules"
import { assertCasaReadyForOperations } from "@/lib/casa/state"
import { casaWeekdayOf, instantForCivilDate, santiagoParts } from "@/lib/casa/time"

const stamp = "2026-12-02T18:00:00.000Z"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

function mark(data) {
  return { fixture: true, purpose: "test", createdAt: stamp, updatedAt: stamp, ...data }
}

function zone(id, status = "active") {
  return {
    id,
    data: mark({
      name: "Prueba zona",
      description: "Dato de prueba. No es una zona del local.",
      sortOrder: 1,
      status,
      onlineReservable: status === "active",
    }),
  }
}

function table(id, overrides = {}) {
  return {
    id,
    data: mark({
      zoneId: "prueba-zona",
      label: "Prueba 1",
      seatsMin: 2,
      seatsMax: 4,
      active: true,
      onlineReservable: true,
      combinable: true,
      sortOrder: 1,
      notes: "Dato de prueba.",
      ...overrides,
    }),
  }
}

function openDay() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function week() {
  return {
    mon: closedCasaDay(),
    tue: openDay(),
    wed: closedCasaDay(),
    thu: closedCasaDay(),
    fri: closedCasaDay(),
    sat: closedCasaDay(),
    sun: closedCasaDay(),
  }
}

function settings(availability = "off", capacity = { operationalCovers: 4, onlineCovers: 2, walkInCovers: 2 }) {
  return mark({
    timeZone: "America/Santiago",
    configured: true,
    availability,
    onlineReservations: false,
    week: week(),
    policies: {
      minLeadMinutes: 120,
      maxLeadDays: 14,
      durationMinutes: 90,
      slotMinutes: 30,
      minParty: 1,
      maxParty: 8,
      toleranceMinutes: 15,
      confirmation: "manual",
    },
    capacity,
  })
}

function graph(overrides = {}) {
  return {
    zones: [zone("prueba-zona")],
    tables: [table("prueba-mesa")],
    combinations: [],
    exceptions: [],
    blocks: [],
    settings: settings(),
    ...overrides,
  }
}

test("los identificadores, los puestos y una zona cualquiera se validan sin copiar salón ni terraza", () => {
  assert.equal(parseCasaOperationalZone(zone("segundo-piso-prueba").data).name, "Prueba zona")
  assert.throws(() => parseCasaOperationalTable(table("x", { zoneId: "../salon" }).data), (error) => error instanceof CasaDataError)
  assert.throws(() => parseCasaOperationalTable(table("x", { seatsMin: 0 }).data), (error) => error.code === "invalid-document")
  assert.throws(() => parseCasaOperationalTable(table("x", { seatsMin: 5, seatsMax: 4 }).data), (error) => error.code === "invalid-document")
  assert.throws(() => parseCasaOperationalTable(table("x", { seatsMax: 31 }).data), (error) => error.code === "invalid-document")
  const parsed = parseCasaOperationsSettings(settings())
  assert.equal(parsed.onlineReservations, false)
  assert.throws(
    () => parseCasaOperationsSettings({ ...settings(), policies: { ...settings().policies, minParty: 8, maxParty: 2 } }),
    (error) => error.code === "invalid-document",
  )
})

test("un horario que cruza medianoche o se superpone se rechaza, y la excepción no reescribe la semana", () => {
  const overnight = week()
  overnight.tue = { closed: false, service: [{ opensAt: "22:00", closesAt: "02:00" }], reservations: [] }
  assert.throws(() => parseCasaOperationsSettings({ ...settings(), week: overnight }), (error) => error.code === "invalid-document")
  const overlap = week()
  overlap.tue = {
    closed: false,
    service: [
      { opensAt: "18:00", closesAt: "20:00" },
      { opensAt: "19:00", closesAt: "21:00" },
    ],
    reservations: [],
  }
  assert.throws(() => parseCasaOperationsSettings({ ...settings(), week: overlap }), (error) => error.code === "invalid-document")
  const outside = week()
  outside.tue = {
    closed: false,
    service: [{ opensAt: "18:00", closesAt: "21:00" }],
    reservations: [{ opensAt: "17:00", closesAt: "19:00" }],
  }
  assert.throws(() => parseCasaOperationsSettings({ ...settings(), week: outside }), (error) => error.code === "invalid-document")

  const source = graph()
  const before = JSON.stringify(source.settings.week)
  source.exceptions = [
    {
      id: "cierre-prueba",
      data: mark({
        date: "2026-12-01",
        kind: "early-close",
        service: null,
        reservations: null,
        endsAt: "19:00",
        zoneIds: null,
        tableIds: null,
        operationalCovers: null,
        note: "Dato de prueba.",
        active: true,
      }),
    },
  ]
  const resolved = resolveCasaDay("2026-12-01", source)
  assert.equal(casaWeekdayOf("2026-12-01"), "tue")
  assert.equal(resolved.service[0].closesAt, "19:00")
  assert.equal(JSON.stringify(source.settings.week), before)
  assert.equal(resolveCasaDay("2026-12-02", source).source, "week")
})

test("dos excepciones del mismo día, una combinación cruzada y la capacidad no se cuentan dos veces", () => {
  const duplicated = graph()
  const exception = {
    date: "2026-12-01",
    kind: "closed",
    service: null,
    reservations: null,
    endsAt: null,
    zoneIds: null,
    tableIds: null,
    operationalCovers: null,
    note: "Dato de prueba.",
    active: true,
  }
  duplicated.exceptions = [
    { id: "una", data: mark(exception) },
    { id: "otra", data: mark(exception) },
  ]
  assert.ok(validateCasaOperations(duplicated).includes("exception-conflict"))

  const combined = graph({
    tables: [table("mesa-a", { seatsMax: 4 }), table("mesa-b", { seatsMax: 6 })],
    combinations: [
      {
        id: "junta",
        data: mark({
          zoneId: "prueba-zona",
          tableIds: ["mesa-a", "mesa-b"],
          label: "Prueba junta",
          active: true,
          onlineReservable: true,
          notes: "Dato de prueba.",
        }),
      },
    ],
    settings: settings("off", { operationalCovers: 10, onlineCovers: 6, walkInCovers: 4 }),
  })
  assert.deepEqual(casaPhysicalCovers(combined), { physical: 10, online: 10, claimedTableIds: ["mesa-a", "mesa-b"] })
  combined.combinations.push({
    id: "otra-junta",
    data: mark({
      zoneId: "prueba-zona",
      tableIds: ["mesa-b", "mesa-a"],
      label: "Repetida",
      active: true,
      onlineReservable: false,
      notes: "",
    }),
  })
  assert.ok(validateCasaOperations(combined).includes("combination-overlap"))
  assert.throws(
    () => parseCasaOperationalCombination(combined.combinations[0].data && { ...combined.combinations[0].data, tableIds: ["mesa-a"] }),
    (error) => error.code === "invalid-document",
  )
})

test("la configuración incompleta, inválida o lista no enciende Casa ni usa el horario de Restaurant", () => {
  assert.equal(assessCasaOperations({ zones: [], tables: [], combinations: [], exceptions: [], blocks: [], settings: null }), "missing")
  assert.equal(assessCasaOperations(graph({ settings: null, tables: [] })), "incomplete")
  assert.equal(assessCasaOperations(graph({ tables: [table("suelta", { zoneId: "salon" })] })), "invalid")
  assert.equal(assessCasaOperations(graph()), "valid-disabled")
  assert.equal(assessCasaOperations(graph({ settings: settings("ready") })), "prepared")
  assert.throws(() => assertCasaReadyForOperations(), (error) => error.code === "disabled")
  const january = santiagoParts(instantForCivilDate("2026-01-15"))
  const july = santiagoParts(instantForCivilDate("2026-07-15"))
  assert.equal(january.iso, "2026-01-15")
  assert.equal(july.iso, "2026-07-15")
  assert.notEqual(january.minutes, july.minutes)

  const source = text("src/lib/casa/operations.ts") + text("src/lib/casa/operations-rules.ts") + text("src/server/casa/operations/service.ts")
  assert.equal(source.includes("defaultWeek"), false)
  assert.equal(source.includes("restaurantSettings"), false)
  assert.equal(source.includes("@/lib/reservations"), false)
  assert.equal(source.includes("@/lib/firebase/model"), false)
  assert.match(text("src/server/casa/operations/service.ts"), /collection\("branches"\)/)
  assert.equal(text("src/app/casa/carta/page.tsx").includes("operations/service"), false)
})

test("sin emulador el servicio de operación no escribe", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "./tests/register-alias.mjs",
      "--input-type=module",
      "-e",
      `import { createCasaZone } from "./src/server/casa/operations/service.ts"
       createCasaZone("prueba-zona", { name: "Prueba", description: null, sortOrder: 1, status: "active", onlineReservable: true })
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
  assert.equal(result.status, 0)
})
