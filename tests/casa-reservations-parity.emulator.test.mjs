import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

import { buildCasaParityOperationsDocument } from "@/lib/casa/reservations/seed-operations"
import { casaReservationZone } from "@/lib/casa/reservations/parity"
import { drillCasaReservationParity } from "@/server/casa/reservations/parity-bridge"
import { saveCasaFloor } from "@/server/casa/operations/restaurant-rules"
import { cancelReservationByCustomer, createPublicReservation, getReservationForStaff, listCasaServiceBoard, listReservationsForStaff, transitionReservation } from "@/server/casa/reservations/parity-service"
import { drillCasaReservation } from "@/server/casa/reservations/service"
import { CasaDataError } from "@/lib/casa/errors"
import { getDb } from "@/server/firebase/firestore"
import { defaultOperationRules, publicRules } from "@/lib/reservations/operations"
import { readPublicBody } from "@/lib/reservations/public-request"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
process.env.PIU_CASA_RESERVATIONS_WRITES = "on"

function futureOpenDateFrom(isoStart, minOffset = 8) {
  const [year, month, day] = isoStart.split("-").map(Number)
  for (let offset = minOffset; offset <= minOffset + 14; offset += 1) {
    const iso = new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10)
    if (new Date(`${iso}T15:00:00Z`).getUTCDay() !== 0) return iso
  }
  throw new Error("No hay una fecha de prueba.")
}

function futureOpenDate() {
  return futureOpenDateFrom(new Date().toISOString().slice(0, 10))
}

const date = futureOpenDate()
const nextDate = futureOpenDateFrom(date)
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
  const restaurantBefore = await getDb().collection("restaurantSettings").doc("operations").get()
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
  const restaurantAfter = await getDb().collection("restaurantSettings").doc("operations").get()
  assert.equal(restaurantAfter.exists, restaurantBefore.exists)
  assert.deepEqual(restaurantAfter.data() ?? null, restaurantBefore.data() ?? null)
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
  const firstKey = randomUUID()
  const secondKey = randomUUID()
  await pendingReservation(firstKey, 5)
  await pendingReservation(secondKey, 5)
  await transitionReservation(session, { id: firstKey, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  let blocked = false
  try {
    await transitionReservation(session, { id: secondKey, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  } catch {
    blocked = true
  }
  assert.equal(blocked, true, "5+5 superan cupo 8")
  await transitionReservation(session, { id: firstKey, action: "cancel", revision: 2 }, new Date("2026-12-01T12:00:00.000Z"))
  await transitionReservation(session, { id: secondKey, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  const hold = await getDb().collection("branches").doc("casa-piu").collection("reservationHolds").doc(`${date}_${casaReservationZone}`).get()
  const bookings = hold.data()?.bookings ?? {}
  assert.equal(Object.keys(bookings).length, 1)
  assert.equal(bookings[secondKey].slots ?? bookings[secondKey].tableIds?.length, 5)
})

test("la lista pagina y el resumen no dependen de una sola página; atención trae el día", async () => {
  await seedOps(40)
  const session = { uid: "owner-test", email: "owner@test.cl", role: "superadmin", displayName: "Owner" }
  const rules = publicRules(defaultOperationRules())
  const early = await drillCasaReservationParity(
    {
      idempotencyKey: randomUUID(),
      date,
      time: "18:00",
      partySize: 2,
      customerName: "Temprano",
      customerPhone: "+56944444444",
      customerEmail: "temprano@ejemplo.cl",
      termsAccepted: true,
    },
    "127.0.0.1",
  )
  await transitionReservation(session, { id: early.id, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z"))
  for (let index = 0; index < 25; index += 1) {
    const body = readPublicBody(
      JSON.stringify({
        idempotencyKey: randomUUID(),
        date,
        preferredTime: "18:00",
        partySize: 2,
        preferredZone: casaReservationZone,
        customerName: `Fila ${index}`,
        customerPhone: "+56955555555",
        customerEmail: `fila${index}@ejemplo.cl`,
        notes: "",
        marketingOptIn: false,
        termsAccepted: true,
      }),
      new Date("2026-12-01T12:00:00.000Z"),
      rules,
    )
    await createPublicReservation(body, `10.12.0.${index + 1}`)
  }
  const first = await listReservationsForStaff(session, { date })
  assert.equal(first.items.length, 20)
  assert.ok(first.nextCursor)
  assert.equal(first.summary?.pending >= 25, true)
  const second = await listReservationsForStaff(session, { date, cursor: first.nextCursor })
  assert.equal([...first.items, ...second.items].some((item) => item.id === early.id), true)
  const pending = await listReservationsForStaff(session, { view: "pending" })
  assert.equal(pending.items.length, 20)
  assert.ok(pending.nextCursor)
  const board = await listCasaServiceBoard(session, new Date(`${date}T16:00:00.000Z`))
  assert.equal(board.arriving.some((item) => item.id === early.id), true)
})

test("el motor legacy no escribe aunque el interruptor de parity esté apagado", async () => {
  const previous = process.env.PIU_CASA_RESERVATIONS_WRITES
  process.env.PIU_CASA_RESERVATIONS_WRITES = "off"
  try {
    await assert.rejects(
      () => drillCasaReservation({ idempotencyKey: randomUUID(), date, time: "18:00", partySize: 2, zoneId: "sala", customerName: "Ana", customerPhone: "+56911111111", customerEmail: "", notes: "" }, new Date(), "legacy"),
      (error) => error instanceof CasaDataError && error.reason === "legacy-disabled",
    )
  } finally {
    process.env.PIU_CASA_RESERVATIONS_WRITES = previous
  }
})

test("excepción de cupo, reagenda y revocación de seguimiento", async () => {
  await seedOps(2)
  const session = { uid: "owner-test", email: "owner@test.cl", role: "superadmin", displayName: "Owner" }
  const created = await drillCasaReservationParity(
    {
      idempotencyKey: randomUUID(),
      date,
      time: "18:00",
      partySize: 4,
      customerName: "Sobre cupo",
      customerPhone: "+56966666666",
      customerEmail: "sobre@ejemplo.cl",
      termsAccepted: true,
    },
    "127.0.0.1",
  )
  await assert.rejects(() => transitionReservation(session, { id: created.id, action: "confirm", revision: 1 }, new Date("2026-12-01T12:00:00.000Z")))
  await transitionReservation(
    session,
    { id: created.id, action: "confirm", revision: 1, exceptionConfirmed: true, reason: "Grupo ya avisado" },
    new Date("2026-12-01T12:00:00.000Z"),
  )
  const { issueReservationTracking, revokeReservationTracking, activeTrackingTokenForStaff } = await import("@/server/casa/reservations/parity-tracking")
  const token = await issueReservationTracking(session, created.id, 2)
  assert.equal(typeof token, "string")
  await revokeReservationTracking(session, created.id, 3)
  assert.equal(await activeTrackingTokenForStaff(session, created.id), null)
  await transitionReservation(
    session,
    { id: created.id, action: "reschedule", revision: 4, proposedDate: nextDate, proposedTime: "19:00", proposedZone: "salon" },
    new Date("2026-12-01T12:00:00.000Z"),
  )
  const moved = await getDb().collection("branches").doc("casa-piu").collection("reservations").doc(created.id).get()
  assert.equal(moved.get("status"), "pending")
  assert.equal(moved.get("proposedDate"), nextDate)
  assert.equal(moved.get("proposedTime"), "19:00")
})

test("Casa: el cliente cancela y el admin revierte al estado anterior", async () => {
  await seedOps(20)
  const session = { uid: "owner-test", email: "owner@test.cl", role: "superadmin", displayName: "Owner" }
  const key = randomUUID()
  const clock = new Date()
  const rules = publicRules(defaultOperationRules())
  const body = readPublicBody(
    JSON.stringify({
      idempotencyKey: key,
      date,
      preferredTime: "18:00",
      partySize: 2,
      preferredZone: casaReservationZone,
      customerName: "Casa Ada",
      customerPhone: "+56933333333",
      customerEmail: "casa@ejemplo.cl",
      notes: "",
      marketingOptIn: false,
      termsAccepted: true,
    }),
    clock,
    rules,
  )
  await createPublicReservation(body, "127.0.0.1", clock)
  await transitionReservation(session, { id: key, action: "confirm", revision: 1 }, clock)
  await cancelReservationByCustomer(key, clock)
  const cancelled = await getReservationForStaff(session, key)
  assert.equal(cancelled.status, "cancelled")
  assert.equal(cancelled.cancelledBy, "customer")
  await transitionReservation(session, { id: key, action: "restore", revision: cancelled.revision }, clock)
  const restored = await getReservationForStaff(session, key)
  assert.equal(restored.status, "confirmed")
  assert.equal(restored.cancelledBy, null)
})