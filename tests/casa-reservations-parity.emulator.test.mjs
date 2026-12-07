import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

import { buildCasaParityOperationsDocument } from "@/lib/casa/reservations/seed-operations"
import { casaReservationZone } from "@/lib/casa/reservations/parity"
import { drillCasaReservationParity } from "@/server/casa/reservations/parity-bridge"
import { saveCasaFloor } from "@/server/casa/operations/restaurant-rules"
import { createPublicReservation } from "@/server/casa/reservations/parity-service"
import { transitionReservation } from "@/server/casa/reservations/parity-service"
import { getDb } from "@/server/firebase/firestore"
import { defaultOperationRules, publicRules } from "@/lib/reservations/operations"
import { readPublicBody } from "@/lib/reservations/public-request"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
process.env.PIU_CASA_RESERVATIONS_WRITES = "on"

const date = "2026-12-10"
const webCovers = 10

const idA = randomUUID()
const idB = randomUUID()

async function seedOps(web) {
  const { resetCasaBranch } = await import("@/server/casa/testing/reset")
  await resetCasaBranch()
  const root = getDb().collection("branches").doc("casa-piu")
  await root.collection("settings").doc("operations").set(buildCasaParityOperationsDocument(web))
}

test("pendiente no ocupa cupo; confirmar respeta personas web y bloquea sobrecupo", async () => {
  await seedOps(webCovers)
  const a = await drillCasaReservationParity(
  {
    idempotencyKey: idA,
      date,
      time: "18:00",
      partySize: 6,
      customerName: "Ana",
      customerPhone: "+56911111111",
      customerEmail: "ana@ejemplo.cl",
      termsAccepted: true,
    },
    "127.0.0.1",
  )
  const holdSnap = await getDb().collection("branches").doc("casa-piu").collection("reservationHolds").doc(`${date}_${casaReservationZone}`).get()
  assert.equal(holdSnap.exists, false, "pendiente no escribe hold")

  const rules = publicRules(defaultOperationRules())
  const body = readPublicBody(
    JSON.stringify({
      idempotencyKey: idB,
      date,
      preferredTime: "18:00",
      partySize: 5,
      preferredZone: casaReservationZone,
      customerName: "Ben",
      customerPhone: "+56922222222",
      customerEmail: "ben@ejemplo.cl",
      notes: "",
      marketingOptIn: false,
      termsAccepted: true,
    }),
    new Date("2026-12-01T12:00:00.000Z"),
    rules,
  )
  const b = await createPublicReservation(body, "127.0.0.1")
  const session = { uid: "owner-test", email: "owner@test.cl", role: "superadmin", displayName: "Owner" }
  await transitionReservation(session, { id: idA, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  const hold = await getDb().collection("branches").doc("casa-piu").collection("reservationHolds").doc(`${date}_${casaReservationZone}`).get()
  const bookings = hold.data()?.bookings ?? {}
  assert.equal(Object.keys(bookings).length, 1)
  assert.equal(bookings[idA].slots ?? bookings[idA].tableIds.length, 6)

  let overflow = false
  try {
    await transitionReservation(session, { id: idB, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  } catch {
    overflow = true
  }
  assert.equal(overflow, true, "6+5 personas superan cupo 10")
})

test("admin puede cambiar cupo web sin tocar Restaurant", async () => {
  await seedOps(8)
  const session = { uid: "owner-test", email: "owner@test.cl", role: "superadmin", displayName: "Owner" }
  const base = await (await import("@/server/casa/operations/restaurant-rules")).getCasaOperationRules()
  await saveCasaFloor(session, {
    serviceMinutes: 90,
    receptionPaused: false,
    fullNotice: base.notices.full.text,
    sectors: { salon: { total: 0, web: 12 }, terrace: { total: 0, web: 0 } },
    week: base.week,
  })
  const snap = await getDb().collection("branches").doc("casa-piu").collection("settings").doc("operations").get()
  assert.equal(snap.data()?.sectors.salon.web, 12)
  assert.equal(snap.data()?.sectors.terrace.web, 0)
  const restaurant = await getDb().collection("restaurantSettings").doc("operations").get()
  assert.equal(restaurant.exists, false)
})

test("bajar cupo web se refleja al leer el piso del día", async () => {
  await seedOps(20)
  const session = { uid: "owner-test", email: "owner@test.cl", role: "superadmin", displayName: "Owner" }
  const { readCasaFloor } = await import("@/server/casa/operations/restaurant-rules")
  const before = await readCasaFloor(session, date)
  assert.equal(before?.rules.sectors.salon.web, 20)
  await saveCasaFloor(session, {
    serviceMinutes: before.rules.serviceMinutes,
    receptionPaused: before.rules.receptionPaused,
    fullNotice: before.rules.notices.full.text,
    sectors: { salon: { total: 0, web: 6 }, terrace: { total: 0, web: 0 } },
    week: before.rules.week,
  })
  const after = await readCasaFloor(session, date)
  assert.equal(after?.rules.sectors.salon.web, 6)
})

test("confirmaciones concurrentes respetan cupo; cancelar libera cupo", async () => {
  await seedOps(8)
  const session = { uid: "owner-test", email: "owner@test.cl", role: "superadmin", displayName: "Owner" }
  const rules = publicRules(defaultOperationRules())
  async function pendingReservation(key, partySize) {
    const body = readPublicBody(
      JSON.stringify({
        idempotencyKey: key,
        date,
        preferredTime: "18:00",
        partySize,
        preferredZone: casaReservationZone,
        customerName: "Cliente",
        customerPhone: "+56933333333",
        customerEmail: "cli@ejemplo.cl",
        notes: "",
        marketingOptIn: false,
        termsAccepted: true,
      }),
      new Date("2026-12-01T12:00:00.000Z"),
      rules,
    )
    return createPublicReservation(body, "127.0.0.1")
  }
  const first = await pendingReservation(randomUUID(), 5)
  const second = await pendingReservation(randomUUID(), 5)
  await transitionReservation(session, { id: first.id, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  let blocked = false
  try {
    await transitionReservation(session, { id: second.id, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  } catch {
    blocked = true
  }
  assert.equal(blocked, true, "5+5 superan cupo 8")
  await transitionReservation(session, { id: first.id, action: "cancel", revision: 2 }, new Date("2026-12-01T12:00:00.000Z"))
  await transitionReservation(session, { id: second.id, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  const hold = await getDb().collection("branches").doc("casa-piu").collection("reservationHolds").doc(`${date}_${casaReservationZone}`).get()
  const bookings = hold.data()?.bookings ?? {}
  assert.equal(Object.keys(bookings).length, 1)
  assert.equal(bookings[second.id].slots ?? bookings[second.id].tableIds?.length, 5)
})