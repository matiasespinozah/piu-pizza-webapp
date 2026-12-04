import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"

import { CasaDataError } from "@/lib/casa/errors"
import { closedCasaDay } from "@/lib/casa/operations"
import { casaWeekdayOf } from "@/lib/casa/time"
import {
  createCasaCombination,
  createCasaException,
  createCasaTable,
  createCasaZone,
  saveCasaOperationsSettings,
  updateCasaCombination,
  updateCasaTable,
  updateCasaZone,
} from "@/server/casa/operations/service"
import {
  drillCasaCancel,
  drillCasaConfirm,
  drillCasaRecover,
  drillCasaReservation,
  drillCasaReschedule,
  drillCasaStatus,
} from "@/server/casa/reservations/service"
import { getDb } from "@/server/firebase/firestore"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")

const now = new Date("2026-12-01T12:00:00.000Z")
const db = getDb()

function key(label) {
  return createHash("sha256").update(String(label)).digest("hex")
}

function openDay() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function settings(maxParty = 8, onlineCovers = 8) {
  const day = openDay()
  return {
    timeZone: "America/Santiago",
    configured: true,
    availability: "ready",
    week: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: closedCasaDay() },
    policies: {
      minLeadMinutes: 0,
      maxLeadDays: 180,
      durationMinutes: 60,
      slotMinutes: 30,
      minParty: 1,
      maxParty,
      toleranceMinutes: 15,
      confirmation: "manual",
    },
    capacity: { operationalCovers: onlineCovers, onlineCovers, walkInCovers: 0 },
  }
}

function request(label, date, time, zoneId, partySize) {
  return {
    idempotencyKey: key(label),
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

function casa(collection) {
  return db.collection("branches").doc("casa-piu").collection(collection)
}

async function occupationFor(date, reservationId) {
  const day = await casa("reservationDays").doc(date).get()
  return (day.data()?.occupations ?? []).filter((item) => item.reservationId === reservationId)
}

async function matches(reservationId) {
  const snap = await casa("reservations").doc(reservationId).get()
  const data = snap.data()
  const rows = await occupationFor(data.date, reservationId)
  if (data.status === "cancelled" || data.status === "rejected" || data.status === "completed") {
    assert.equal(rows.length, 0, reservationId)
    return data
  }
  assert.equal(rows.length, 1, reservationId)
  const row = rows[0]
  assert.equal(row.date, data.date)
  assert.equal(row.zoneId, data.zoneId)
  assert.equal(row.covers, data.partySize)
  assert.deepEqual(row.tableIds, data.tableIds)
  const [hour, minute] = data.start.split(":").map(Number)
  assert.equal(row.startMin, hour * 60 + minute)
  return data
}

test("combinaciones, configuración, idempotencia y límites quedan consistentes", async () => {
  const { resetCasaBranch } = await import("@/server/casa/testing/reset")
  await resetCasaBranch()
  await createCasaZone("zona-combo", {
    name: "Zona combo",
    description: "Dato de prueba.",
    sortOrder: 1,
    status: "active",
    onlineReservable: true,
  })
  await createCasaTable("mesa-c", {
    zoneId: "zona-combo",
    label: "A",
    seatsMin: 1,
    seatsMax: 4,
    active: true,
    onlineReservable: true,
    combinable: true,
    sortOrder: 1,
    notes: "",
  })
  await createCasaTable("mesa-d", {
    zoneId: "zona-combo",
    label: "B",
    seatsMin: 1,
    seatsMax: 4,
    active: true,
    onlineReservable: true,
    combinable: true,
    sortOrder: 2,
    notes: "",
  })
  await createCasaCombination("junta", {
    zoneId: "zona-combo",
    tableIds: ["mesa-c", "mesa-d"],
    label: "A+B",
    active: true,
    onlineReservable: true,
    binding: "temporary",
    notes: "",
  })
  await saveCasaOperationsSettings(settings())

  for (const date of ["2027-04-05", "2027-04-06", "2027-04-07"]) {
    const pair = await Promise.allSettled([
      drillCasaReservation(request(`cupo-${date}`, date, "18:00", "zona-combo", 2), now, `cupo-${date}`),
      saveCasaOperationsSettings(settings(8, 0)),
    ])
    const settingsSnap = await casa("settings").doc("operations").get()
    const day = await casa("reservationDays").doc(date).get()
    const occupied = (day.data()?.occupations ?? []).some((item) => item.consuming)
    const online = settingsSnap.data().capacity.onlineCovers
    assert.equal(occupied && online === 0, false, date)
    assert.equal(pair.some((item) => item.status === "fulfilled"), true)
    if (online === 0) await saveCasaOperationsSettings(settings())
  }
  await saveCasaOperationsSettings(settings())

  const comboDates = ["2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05"]
  for (const date of comboDates) {
    const pair = await Promise.allSettled([
      drillCasaReservation(request(`combo-1-${date}`, date, "18:00", "zona-combo", 8), now, `c1-${date}`),
      drillCasaReservation(request(`combo-2-${date}`, date, "18:00", "zona-combo", 8), now, `c2-${date}`),
    ])
    const ok = pair.filter((item) => item.status === "fulfilled")
    assert.equal(ok.length, 1, date)
    const data = await matches(ok[0].value.id)
    assert.deepEqual(data.tableIds, ["mesa-c", "mesa-d"])
    const day = await casa("reservationDays").doc(date).get()
    const tables = day.data().occupations.flatMap((item) => item.tableIds)
    assert.equal(new Set(tables).size, tables.length)
    assert.equal(day.data().occupations.length, 1)
  }

  const mixedDates = ["2027-03-01", "2027-03-02", "2027-03-03", "2027-03-04", "2027-03-05"]
  for (const date of mixedDates) {
    const pair = await Promise.allSettled([
      drillCasaReservation(request(`solo-${date}`, date, "19:00", "zona-combo", 4), now, `s-${date}`),
      drillCasaReservation(request(`grupo-${date}`, date, "19:00", "zona-combo", 8), now, `g-${date}`),
    ])
    const ok = pair.filter((item) => item.status === "fulfilled")
    assert.equal(ok.length, 1, date)
    const data = await matches(ok[0].value.id)
    assert.equal(data.partySize === 4 || data.partySize === 8, true)
    assert.equal(data.tableIds.length, data.partySize === 8 ? 2 : 1)
    const day = await casa("reservationDays").doc(date).get()
    assert.equal(day.data().occupations.length, 1)
  }

  await createCasaZone("zona-mesa", {
    name: "Zona mesa",
    description: null,
    sortOrder: 2,
    status: "active",
    onlineReservable: true,
  })
  await createCasaTable("mesa-sola", {
    zoneId: "zona-mesa",
    label: "Sola",
    seatsMin: 1,
    seatsMax: 4,
    active: true,
    onlineReservable: true,
    combinable: false,
    sortOrder: 1,
    notes: "",
  })
  for (const date of ["2027-04-08", "2027-04-09"]) {
    const pair = await Promise.allSettled([
      drillCasaReservation(request(`mesa-${date}`, date, "18:00", "zona-mesa", 2), now, `mesa-${date}`),
      updateCasaTable("mesa-sola", { active: false, onlineReservable: false }),
    ])
    const table = await casa("tables").doc("mesa-sola").get()
    const day = await casa("reservationDays").doc(date).get()
    const usesTable = (day.data()?.occupations ?? []).some((item) => item.tableIds.includes("mesa-sola") && item.consuming)
    assert.equal(usesTable && table.data().active === false, false, date)
    assert.equal(pair.filter((item) => item.status === "fulfilled").length >= 1, true)
    if (!table.data().active) await updateCasaTable("mesa-sola", { active: true, onlineReservable: true })
  }

  const zoneRace = await Promise.allSettled([
    drillCasaReservation(request("zona-carrera", "2027-04-12", "18:00", "zona-mesa", 2), now, "zona-carrera"),
    updateCasaZone("zona-mesa", { status: "inactive", onlineReservable: false }),
  ])
  const zone = await casa("zones").doc("zona-mesa").get()
  const zoneDay = await casa("reservationDays").doc("2027-04-12").get()
  const zoneOccupied = (zoneDay.data()?.occupations ?? []).length > 0
  assert.equal(zone.data().status === "inactive" && zoneOccupied, false)
  assert.equal(zoneRace.some((item) => item.status === "fulfilled"), true)
  if (zone.data().status !== "active") await updateCasaZone("zona-mesa", { status: "active", onlineReservable: true })

  const closed = closedCasaDay()
  const weekday = casaWeekdayOf("2027-02-01")
  const narrowed = settings()
  narrowed.week[weekday] = closed
  await assert.rejects(() => saveCasaOperationsSettings(narrowed), (error) => error instanceof CasaDataError && error.reason === "occupancy")
  assert.equal((await casa("settings").doc("operations").get()).data().week[weekday].closed, false)

  const hoursRace = await Promise.allSettled([
    drillCasaReservation(request("horario", "2027-04-13", "18:00", "zona-mesa", 2), now, "horario"),
    createCasaException("cierre-13", {
      date: "2027-04-13",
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
  ])
  const exception = await casa("exceptions").doc("cierre-13").get()
  const hoursDay = await casa("reservationDays").doc("2027-04-13").get()
  const hoursOccupied = (hoursDay.data()?.occupations ?? []).some((item) => item.consuming)
  const exceptionClosed = exception.exists && exception.data().active === true && exception.data().kind === "closed"
  assert.equal(hoursOccupied && exceptionClosed, false)
  assert.equal(hoursRace.some((item) => item.status === "fulfilled"), true)

  const comboRace = await Promise.allSettled([
    drillCasaReservation(request("combo-cambio", "2027-04-14", "18:00", "zona-combo", 8), now, "combo-cambio"),
    updateCasaCombination("junta", { active: false, onlineReservable: false }),
  ])
  const combination = await casa("combinations").doc("junta").get()
  const comboDay = await casa("reservationDays").doc("2027-04-14").get()
  const comboOccupied = (comboDay.data()?.occupations ?? []).some((item) => item.covers === 8 && item.consuming)
  assert.equal(comboOccupied && combination.data().active === false, false)
  assert.equal(comboRace.some((item) => item.status === "fulfilled"), true)
  if (!combination.data().active) await updateCasaCombination("junta", { active: true, onlineReservable: true })

  const first = await drillCasaReservation(request("recupera", "2027-04-15", "18:00", "zona-mesa", 2), now, "recupera")
  const again = await drillCasaReservation(request("recupera", "2027-04-15", "18:00", "zona-mesa", 2), now, "recupera-2")
  assert.equal(again.id, first.id)
  assert.equal(again.token, first.token)
  assert.equal(again.repeated, true)
  const recovered = await drillCasaRecover(key("recupera"), now, "recupera-status")
  assert.equal(recovered.token, first.token)
  const beforeCount = (await casa("reservations").get()).size
  await assert.rejects(
    () => drillCasaRecover(key("credencial-incorrecta"), now, "recupera-mala"),
    (error) => error instanceof CasaDataError,
  )
  await assert.rejects(
    () => drillCasaReservation({ ...request("recupera", "2027-04-15", "18:00", "zona-mesa", 2), customerName: "Otra Persona" }, now, "recupera-distinta"),
    (error) => error instanceof CasaDataError && error.reason === "idempotency",
  )
  assert.equal((await casa("reservations").get()).size, beforeCount)
  await assert.rejects(() => drillCasaStatus(first.publicCode, now, "codigo-publico"), (error) => error instanceof CasaDataError)
  const rootBefore = (await db.collection("reservations").doc(first.id).get()).data() ?? null
  assert.equal(rootBefore, null)

  const blocked = await drillCasaReservation(request("ocupada-base", "2027-04-16", "18:00", "zona-mesa", 2), now, "ocupada-base")
  const mover = await drillCasaReservation(request("ocupada-mover", "2027-04-16", "19:00", "zona-mesa", 2), now, "ocupada-mover")
  const original = (await casa("reservations").doc(mover.id).get()).data()
  await assert.rejects(
    () => drillCasaReschedule(mover.id, request("ignora", "2027-04-16", "18:00", "zona-mesa", 2), now),
    (error) => error instanceof CasaDataError,
  )
  const kept = await matches(mover.id)
  assert.equal(kept.start, original.start)
  assert.equal(kept.date, "2027-04-16")
  await matches(blocked.id)

  const moved = await drillCasaReschedule(mover.id, request("ignora", "2027-04-19", "18:00", "zona-mesa", 4), now)
  assert.equal(moved, "pending")
  const movedData = await matches(mover.id)
  assert.equal(movedData.date, "2027-04-19")
  assert.equal(movedData.partySize, 4)
  assert.equal((await occupationFor("2027-04-16", mover.id)).length, 0)

  await createCasaZone("zona-dos", {
    name: "Zona dos",
    description: null,
    sortOrder: 3,
    status: "active",
    onlineReservable: true,
  })
  await createCasaTable("mesa-dos", {
    zoneId: "zona-dos",
    label: "Dos",
    seatsMin: 1,
    seatsMax: 4,
    active: true,
    onlineReservable: true,
    combinable: false,
    sortOrder: 1,
    notes: "",
  })
  await drillCasaReschedule(mover.id, request("ignora", "2027-04-19", "18:30", "zona-dos", 2), now)
  const zoned = await matches(mover.id)
  assert.equal(zoned.zoneId, "zona-dos")
  assert.deepEqual(zoned.tableIds, ["mesa-dos"])

  const grouped = await drillCasaReservation(request("recombo", "2027-04-20", "18:00", "zona-combo", 2), now, "recombo")
  await drillCasaReschedule(grouped.id, request("ignora", "2027-04-20", "19:00", "zona-combo", 8), now)
  const groupedData = await matches(grouped.id)
  assert.equal(groupedData.partySize, 8)
  assert.equal(groupedData.tableIds.length, 2)

  const both = await drillCasaReservation(request("ambos", "2027-04-21", "18:00", "zona-mesa", 2), now, "ambos")
  const clash = await Promise.allSettled([
    drillCasaCancel(both.id, now),
    drillCasaReschedule(both.id, request("ignora", "2027-04-21", "19:00", "zona-mesa", 2), now),
  ])
  assert.equal(clash.some((item) => item.status === "fulfilled"), true)
  await matches(both.id)

  const decision = await drillCasaReservation(request("decision", "2027-04-22", "18:00", "zona-mesa", 2), now, "decision")
  const decisionRace = await Promise.allSettled([drillCasaConfirm(decision.id, now), drillCasaCancel(decision.id, now)])
  assert.equal(decisionRace.filter((item) => item.status === "fulfilled").length >= 1, true)
  const decisionData = await matches(decision.id)
  assert.equal(decisionData.status === "confirmed" || decisionData.status === "cancelled", true)

  const fullDate = "2027-04-23"
  const occupations = Array.from({ length: 80 }, (_, index) => ({
    reservationId: `llena-${index}`,
    tableIds: ["mesa-fantasma"],
    zoneId: "zona-mesa",
    date: fullDate,
    startMin: 10 * 60,
    endMin: 11 * 60,
    covers: 1,
    consuming: true,
    kind: "reservation",
    expiresAt: null,
  }))
  await casa("reservationDays").doc(fullDate).set({
    fixture: true,
    purpose: "test",
    date: fullDate,
    codes: [],
    occupations,
    updatedAt: now.toISOString(),
  })
  const sizeBefore = (await casa("reservations").get()).size
  await assert.rejects(
    () => drillCasaReservation(request("llena", fullDate, "18:00", "zona-mesa", 2), now, "llena"),
    (error) => error instanceof CasaDataError && error.reason === "day",
  )
  assert.equal((await casa("reservations").get()).size, sizeBefore)
  assert.equal((await casa("reservationDays").doc(fullDate).get()).data().occupations.length, 80)

  let rejected = 0
  for (let attempt = 0; attempt < 9; attempt += 1) {
    try {
      await drillCasaReservation({ idempotencyKey: "corta" }, now, "abuso")
    } catch (error) {
      assert.equal(error instanceof CasaDataError, true)
      if (error.reason === "rate") rejected += 1
    }
  }
  assert.equal(rejected >= 1, true)

  await createCasaException("cierre-vacio", {
    date: "2027-04-26",
    kind: "closed",
    service: null,
    reservations: null,
    endsAt: null,
    zoneIds: null,
    tableIds: null,
    operationalCovers: null,
    note: "Dato de prueba.",
    active: false,
  })
})
