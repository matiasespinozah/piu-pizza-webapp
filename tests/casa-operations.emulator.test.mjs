import test from "node:test"
import assert from "node:assert/strict"

import { CasaDataError } from "@/lib/casa/errors"
import { assertCasaReadyForOperations, casaBranchSnapshot } from "@/lib/casa/state"
import { closedCasaDay } from "@/lib/casa/operations"
import {
  commitCasaOperations,
  createCasaBlock,
  createCasaCombination,
  createCasaException,
  createCasaTable,
  createCasaZone,
  saveCasaOperationsSettings,
  updateCasaTable,
  updateCasaZone,
} from "@/server/casa/operations/service"
import { getDb } from "@/server/firebase/firestore"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Estas pruebas solo corren dentro del emulador. No hay fallback a producción.")
assert.match(process.env.FIRESTORE_EMULATOR_HOST, /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.GCLOUD_PROJECT, "piu-pizza-cl")

function day(open) {
  if (!open) return closedCasaDay()
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function settings(availability, covers) {
  return {
    timeZone: "America/Santiago",
    configured: true,
    availability,
    week: { mon: day(false), tue: day(true), wed: day(false), thu: day(false), fri: day(false), sat: day(false), sun: day(false) },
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
    capacity: { operationalCovers: covers, onlineCovers: 2, walkInCovers: 2 },
  }
}

function zone(name) {
  return { name, description: "Dato de prueba. No es una zona de Casa.", sortOrder: 1, status: "active", onlineReservable: true }
}

function table(zoneId, seatsMax) {
  return {
    zoneId,
    label: "Prueba 1",
    seatsMin: 2,
    seatsMax,
    active: true,
    onlineReservable: true,
    combinable: true,
    sortOrder: 1,
    notes: "Dato de prueba.",
  }
}

test("la operación de Casa no modifica zonas, mesas, horarios ni cupos de Restaurant", async () => {
  const { resetCasaBranch } = await import("@/server/casa/testing/reset")
  await resetCasaBranch()
  const db = getDb()
  await db.collection("tables").doc("mismo-id").set({ marker: "restaurant", seats: 4, zone: "salon" })
  await db.collection("zones").doc("salon").set({ marker: "restaurant", name: "Salón" })
  await db.collection("restaurantSettings").doc("operations").set({ marker: "restaurant", maxParty: { salon: 15, terrace: 20 } })
  await db.collection("reservationDays").doc("2026-12-02").set({ marker: "restaurant" })
  await db.collection("reservationHolds").doc("2026-12-02_salon").set({ marker: "restaurant" })
  const before = {
    table: (await db.collection("tables").doc("mismo-id").get()).data(),
    zone: (await db.collection("zones").doc("salon").get()).data(),
    settings: (await db.collection("restaurantSettings").doc("operations").get()).data(),
    day: (await db.collection("reservationDays").doc("2026-12-02").get()).data(),
    hold: (await db.collection("reservationHolds").doc("2026-12-02_salon").get()).data(),
  }

  await createCasaZone("prueba-zona", zone("Prueba zona"))
  await createCasaTable("mismo-id", table("prueba-zona", 4))
  await updateCasaTable("mismo-id", { seatsMax: 6 })
  await saveCasaOperationsSettings(settings("off", 6))
  await assert.rejects(() => createCasaTable("intrusa", table("salon", 4)), (error) => error instanceof CasaDataError)
  await assert.rejects(
    () =>
      createCasaCombination("junta", {
        zoneId: "prueba-zona",
        tableIds: ["mismo-id", "solo-restaurant"],
        label: "Prueba junta",
        active: true,
        onlineReservable: false,
        notes: "Dato de prueba.",
      }),
    (error) => error instanceof CasaDataError,
  )
  await assert.rejects(() => createCasaZone("../zones/salon", zone("Escape")), (error) => error instanceof CasaDataError)
  await assert.rejects(() => updateCasaZone("prueba-zona", { status: "inactive", onlineReservable: false }), (error) => error instanceof CasaDataError)
  await updateCasaTable("mismo-id", { active: false, onlineReservable: false })
  await updateCasaZone("prueba-zona", { status: "inactive", onlineReservable: false })
  await assert.rejects(() => saveCasaOperationsSettings(settings("off", 100)), (error) => error instanceof CasaDataError)

  await assert.rejects(
    () =>
      commitCasaOperations({
        zones: [{ id: "no-escribir", input: zone("No escribir") }],
        tables: [{ id: "mesa-ajena", input: table("salon", 4) }],
        combinations: [],
        exceptions: [],
        blocks: [],
        settings: settings("off", 4),
      }),
    (error) => error instanceof CasaDataError && error.code === "invalid-document",
  )

  const committed = await commitCasaOperations({
    zones: [{ id: "prueba-zona", input: zone("Prueba zona") }],
    tables: [{ id: "mismo-id", input: table("prueba-zona", 4) }, { id: "prueba-dos", input: { ...table("prueba-zona", 4), label: "Prueba 2" } }],
    combinations: [],
    exceptions: [],
    blocks: [],
    settings: { ...settings("ready", 6), capacity: { operationalCovers: 6, onlineCovers: 4, walkInCovers: 2 } },
  })

  await createCasaException("cierre-prueba", {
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
  })
  await assert.rejects(
    () =>
      createCasaException("cierre-repetido", {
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
      }),
    (error) => error instanceof CasaDataError,
  )
  await createCasaBlock("bloqueo-prueba", {
    scope: "zone",
    targetId: "prueba-zona",
    date: "2026-12-01",
    startsAt: null,
    endsAt: null,
    reason: "Dato de prueba.",
    active: true,
  })
  await assert.rejects(
    () =>
      createCasaBlock("bloqueo-ajeno", {
        scope: "zone",
        targetId: "salon",
        date: "2026-12-01",
        startsAt: null,
        endsAt: null,
        reason: "Dato de prueba.",
        active: true,
      }),
    (error) => error instanceof CasaDataError,
  )

  assert.equal(committed.path, "branches/casa-piu/settings/operations")
  assert.equal(committed.readiness, "prepared")
  assert.equal(casaBranchSnapshot().status, "disabled")
  assert.throws(() => assertCasaReadyForOperations(), (error) => error.code === "disabled")
  const casaSettings = (await db.collection("branches").doc("casa-piu").collection("settings").doc("operations").get()).data()
  assert.equal(casaSettings.onlineReservations, false)
  assert.equal(casaSettings.week.tue.service[0].closesAt, "21:00")
  assert.equal(await db.collection("branches").doc("casa-piu").collection("zones").doc("no-escribir").get().then((item) => item.exists), false)
  assert.equal(await db.collection("branches").doc("casa-piu").collection("blocks").doc("bloqueo-ajeno").get().then((item) => item.exists), false)
  assert.equal((await db.collection("branches").doc("casa-piu").collection("tables").doc("mismo-id").get()).data().seatsMax, 4)
  assert.equal((await db.collection("tables").doc("mismo-id").get()).data().seats, 4)
  assert.deepEqual((await db.collection("tables").doc("mismo-id").get()).data(), before.table)
  assert.deepEqual((await db.collection("zones").doc("salon").get()).data(), before.zone)
  assert.deepEqual((await db.collection("restaurantSettings").doc("operations").get()).data(), before.settings)
  assert.deepEqual((await db.collection("reservationDays").doc("2026-12-02").get()).data(), before.day)
  assert.deepEqual((await db.collection("reservationHolds").doc("2026-12-02_salon").get()).data(), before.hold)
  assert.equal(await db.collection("tables").doc("intrusa").get().then((item) => item.exists), false)
})
