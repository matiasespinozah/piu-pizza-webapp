import test from "node:test"
import assert from "node:assert/strict"

import { createHash } from "node:crypto"

import { CasaDataError } from "@/lib/casa/errors"
import { closedCasaDay } from "@/lib/casa/operations"
import { assertCasaReadyForOperations } from "@/lib/casa/state"
import { createCasaBlock, createCasaTable, createCasaZone, saveCasaOperationsSettings } from "@/server/casa/operations/service"
import {
  assertCasaReservationsStayClosed,
  drillCasaCancel,
  drillCasaReservation,
  drillCasaReschedule,
  drillCasaStatus,
} from "@/server/casa/reservations/service"
import { getDb } from "@/server/firebase/firestore"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")

const now = new Date("2026-12-01T12:00:00.000Z")

function openDay() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function settings(onlineCovers = 2) {
  const day = openDay()
  return {
    timeZone: "America/Santiago",
    configured: true,
    availability: "ready",
    week: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: closedCasaDay() },
    policies: {
      minLeadMinutes: 0,
      maxLeadDays: 30,
      durationMinutes: 60,
      slotMinutes: 30,
      minParty: 1,
      maxParty: 4,
      toleranceMinutes: 15,
      confirmation: "manual",
    },
    capacity: { operationalCovers: 4, onlineCovers, walkInCovers: 4 - onlineCovers },
  }
}

function key(label) {
  return createHash("sha256").update(String(label)).digest("hex")
}

function request(id, date, time = "18:00", zoneId = "prueba-zona", partySize = 2) {
  return {
    idempotencyKey: key(id),
    date,
    time,
    partySize,
    zoneId,
    customerName: "Ana Prueba",
    customerPhone: "+56911111111",
    customerEmail: "",
    notes: "Dato de prueba.",
  }
}

test("dos solicitudes concurrentes no duplican la mesa ni tocan Restaurant", async () => {
  const { resetCasaBranch } = await import("@/server/casa/testing/reset")
  await resetCasaBranch()
  const db = getDb()
  await db.collection("reservations").doc("mismo-id").set({ marker: "restaurant", partySize: 9 })
  await db.collection("reservationHolds").doc("2026-12-02_salon").set({ marker: "restaurant" })
  await db.collection("reservationDays").doc("2026-12-02").set({ marker: "restaurant" })
  await db.collection("restaurantSettings").doc("operations").set({ marker: "restaurant", maxParty: { salon: 15, terrace: 20 } })
  await db.collection("tables").doc("mesa-a").set({ marker: "restaurant", seats: 4 })
  const before = {
    reservation: (await db.collection("reservations").doc("mismo-id").get()).data(),
    hold: (await db.collection("reservationHolds").doc("2026-12-02_salon").get()).data(),
    day: (await db.collection("reservationDays").doc("2026-12-02").get()).data(),
    settings: (await db.collection("restaurantSettings").doc("operations").get()).data(),
    table: (await db.collection("tables").doc("mesa-a").get()).data(),
  }

  await createCasaZone("prueba-zona", { name: "Prueba zona", description: "Dato de prueba.", sortOrder: 1, status: "active", onlineReservable: true })
  await createCasaTable("mesa-a", {
    zoneId: "prueba-zona",
    label: "Prueba 1",
    seatsMin: 2,
    seatsMax: 4,
    active: true,
    onlineReservable: true,
    combinable: true,
    sortOrder: 1,
    notes: "Dato de prueba.",
  })
  await saveCasaOperationsSettings(settings(2))

  let wins = 0
  for (const date of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-08", "2026-12-09"]) {
    const pair = await Promise.allSettled([
      drillCasaReservation(request(`a-${date}`, date), now, `ra-${date}`),
      drillCasaReservation(request(`b-${date}`, date), now, `rb-${date}`),
    ])
    const ok = pair.filter((item) => item.status === "fulfilled")
    assert.equal(ok.length, 1, date)
    wins += 1
    const day = await db.collection("branches").doc("casa-piu").collection("reservationDays").doc(date).get()
    assert.equal(day.data().occupations.length, 1)
  }
  assert.equal(wins, 5)

  const same = request("misma-clave", "2026-12-10")
  const repeated = await Promise.all([
    drillCasaReservation(same, now, "idem-a"),
    drillCasaReservation(same, now, "idem-b"),
  ])
  assert.equal(new Set(repeated.map((item) => item.publicCode)).size, 1)
  assert.equal(repeated.every((item) => item.token === repeated[0].token && item.token.length === 64), true)
  await assert.rejects(
    () => drillCasaReservation({ ...same, customerName: "Otra Persona" }, now, "idem-c"),
    (error) => error instanceof CasaDataError && error.reason === "idempotency",
  )

  const created = await drillCasaReservation(request("cancelar", "2026-12-15"), now, "cancel")
  const [first, second] = await Promise.all([drillCasaCancel(created.id, now), drillCasaCancel(created.id, now)])
  assert.equal(first, "cancelled")
  assert.equal(second, "cancelled")
  const cancelledDay = await db.collection("branches").doc("casa-piu").collection("reservationDays").doc("2026-12-15").get()
  assert.equal(cancelledDay.data().occupations.length, 0)

  const movable = await drillCasaReservation(request("mover", "2026-12-16", "18:00"), now, "move")
  const moved = await Promise.allSettled([
    drillCasaReschedule(movable.id, request(movable.id, "2026-12-16", "19:00"), now),
    drillCasaReschedule(movable.id, request(movable.id, "2026-12-16", "19:30"), now),
  ])
  assert.equal(moved.filter((item) => item.status === "fulfilled").length >= 1, true)
  const stored = await db.collection("branches").doc("casa-piu").collection("reservations").doc(movable.id).get()
  assert.equal(["19:00", "19:30", "18:00"].includes(stored.data().start), true)
  const movedDay = await db.collection("branches").doc("casa-piu").collection("reservationDays").doc("2026-12-16").get()
  const movedOccupation = movedDay.data().occupations.find((item) => item.reservationId === movable.id)
  assert.equal(movedOccupation.tableIds.join(","), stored.data().tableIds.join(","))
  assert.equal(movedOccupation.covers, stored.data().partySize)

  const raced = await Promise.allSettled([
    drillCasaReservation(request("contra-bloqueo", "2026-12-17"), now, "block"),
    createCasaBlock("bloqueo-dia", {
      scope: "venue",
      targetId: null,
      date: "2026-12-17",
      startsAt: null,
      endsAt: null,
      reason: "Dato de prueba.",
      active: true,
    }),
  ])
  const createdRace = raced.find((item) => item.status === "fulfilled" && item.value && item.value.publicCode)
  const reservationExists = createdRace
    ? (await db.collection("branches").doc("casa-piu").collection("reservations").doc(createdRace.value.id).get()).exists
    : false
  const blockExists = (await db.collection("branches").doc("casa-piu").collection("blocks").doc("bloqueo-dia").get()).exists
  assert.equal(reservationExists && blockExists && raced.every((item) => item.status === "fulfilled"), false)

  assert.throws(() => assertCasaReservationsStayClosed(), (error) => error.code === "disabled")
  assert.throws(() => assertCasaReadyForOperations(), (error) => error.code === "disabled")
  const view = await drillCasaStatus(created.token, now, "status")
  assert.equal(view.publicCode, created.publicCode)
  assert.equal(view.phone, undefined)
  assert.equal((await db.collection("branches").doc("casa-piu").collection("reservations").doc("mismo-id").get()).exists, false)
  await db.collection("branches").doc("casa-piu").collection("reservations").doc("mismo-id").set({
    fixture: true,
    purpose: "test",
    status: "pending",
    date: "2026-12-20",
    start: "18:00",
    end: "19:00",
    durationMinutes: 60,
    partySize: 2,
    zoneId: "prueba-zona",
    zoneName: "Prueba zona",
    tableIds: ["mesa-a"],
    publicCode: "CASA-0099",
    customerName: "Marca Casa",
    customerPhone: "+56911111111",
    customerEmail: "",
    notes: "Dato de prueba.",
    channel: "drill",
    revision: 1,
    requestHash: "marca",
    events: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  })
  await db.collection("branches").doc("casa-piu").collection("reservationDays").doc("2026-12-20").set({
    fixture: true,
    purpose: "test",
    date: "2026-12-20",
    codes: ["CASA-0099"],
    occupations: [
      {
        reservationId: "mismo-id",
        tableIds: ["mesa-a"],
        zoneId: "prueba-zona",
        date: "2026-12-20",
        startMin: 18 * 60,
        endMin: 19 * 60,
        covers: 2,
        consuming: true,
        kind: "reservation",
        expiresAt: null,
      },
    ],
    updatedAt: now.toISOString(),
  })
  assert.equal(await drillCasaCancel("mismo-id", now), "cancelled")
  assert.equal((await db.collection("branches").doc("casa-piu").collection("reservations").doc("mismo-id").get()).data().status, "cancelled")
  assert.deepEqual((await db.collection("reservations").doc("mismo-id").get()).data(), before.reservation)
  assert.deepEqual((await db.collection("reservationHolds").doc("2026-12-02_salon").get()).data(), before.hold)
  assert.deepEqual((await db.collection("reservationDays").doc("2026-12-02").get()).data(), before.day)
  assert.deepEqual((await db.collection("restaurantSettings").doc("operations").get()).data(), before.settings)
  assert.deepEqual((await db.collection("tables").doc("mesa-a").get()).data(), before.table)
})
