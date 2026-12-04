/**
 * Resultados históricos (Hito 11A, emulador; no re-ejecutar en 11B) para 11C:
 * - 10 simultáneas 18h/19h: 10/10 OK tras coordinación por fecha.
 * - 25 simultáneas mismo slot 18:00: típico 6–15/25 OK; el resto conflict/retry-exhausted.
 * - Sin overlap/table en rechazos válidos; contención en coordination/{fecha}.
 */
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"

import { CasaDataError } from "@/lib/casa/errors"
import { createCasaTable, createCasaZone, saveCasaOperationsSettings } from "@/server/casa/operations/service"
import { drillCasaReservation } from "@/server/casa/reservations/service"
import { resetCasaBranch } from "@/server/casa/testing/reset"
import { getDb } from "@/server/firebase/firestore"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")

const now = new Date("2032-06-01T12:00:00.000Z")
const baseDate = "2032-06-18"
const db = getDb()

function key(label) {
  return createHash("sha256").update(String(label)).digest("hex")
}

function openDay() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function request(label, time, date = baseDate) {
  return {
    idempotencyKey: key(label),
    date,
    time,
    partySize: 2,
    zoneId: "zona-conc",
    customerName: "Ana Prueba",
    customerPhone: "+56911111111",
    customerEmail: "",
    notes: "",
  }
}

function reasonOf(error) {
  if (!(error instanceof CasaDataError)) return `tech:${error?.name ?? "error"}`
  return error.reason ? `${error.code}/${error.reason}` : error.code
}

function timeForIndex(index, count) {
  if (count <= 10) return index % 2 === 0 ? "18:00" : "19:00"
  return "18:00"
}

async function setupTables(count) {
  await resetCasaBranch()
  await createCasaZone("zona-conc", {
    name: "Concurrencia",
    description: null,
    sortOrder: 1,
    status: "active",
    onlineReservable: true,
  })
  for (let index = 0; index < count; index += 1) {
    await createCasaTable(`mesa-conc-${index}`, {
      zoneId: "zona-conc",
      label: String(index + 1),
      seatsMin: 1,
      seatsMax: 4,
      active: true,
      onlineReservable: true,
      combinable: false,
      sortOrder: index + 1,
      notes: "",
    })
  }
  const day = openDay()
  await saveCasaOperationsSettings({
    timeZone: "America/Santiago",
    configured: true,
    availability: "ready",
    week: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
    policies: {
      minLeadMinutes: 0,
      maxLeadDays: 90,
      durationMinutes: 60,
      slotMinutes: 30,
      minParty: 1,
      maxParty: 4,
      toleranceMinutes: 15,
      confirmation: "manual",
    },
    capacity: { operationalCovers: count, onlineCovers: count, walkInCovers: 0 },
  })
}

async function burstSameDay(n) {
  const results = await Promise.allSettled(
    Array.from({ length: n }, (_, index) =>
      drillCasaReservation(request(`conc-${n}-${index}`, timeForIndex(index, n)), now, `conc-rate-${n}-${index}`),
    ),
  )
  let ok = 0
  const reasons = new Map()
  const ids = new Set()
  for (const item of results) {
    if (item.status === "fulfilled") {
      ok += 1
      ids.add(item.value.id)
    } else {
      reasons.set(reasonOf(item.reason), (reasons.get(reasonOf(item.reason)) ?? 0) + 1)
    }
  }
  return { ok, reasons: Object.fromEntries(reasons), uniqueIds: ids.size }
}

test("10 simultáneas mismo día (18h/19h)", async () => {
  await setupTables(30)
  const burst = await burstSameDay(10)
  assert.equal(burst.ok, 10, JSON.stringify(burst))
  assert.equal(burst.reasons["conflict/retry-exhausted"] ?? 0, 0)
  assert.equal(burst.reasons["unavailable/overlap"] ?? 0, 0)
})

test("25 simultáneas 18h y coordinación con configuración", async () => {
  await setupTables(30)
  const twentyFive = await burstSameDay(25)
  assert.equal(twentyFive.ok, 25, JSON.stringify(twentyFive))
  assert.equal(twentyFive.reasons["unavailable/overlap"] ?? 0, 0)
  assert.equal(twentyFive.reasons["unavailable/table"] ?? 0, 0)
  assert.equal(twentyFive.reasons["conflict/retry-exhausted"] ?? 0, 0)
  assert.equal(twentyFive.reasons["conflict/transaction"] ?? 0, 0)
  assert.equal(twentyFive.uniqueIds, 25)

  const settingsOff = {
    timeZone: "America/Santiago",
    configured: true,
    availability: "ready",
    week: { mon: openDay(), tue: openDay(), wed: openDay(), thu: openDay(), fri: openDay(), sat: openDay(), sun: openDay() },
    policies: {
      minLeadMinutes: 0,
      maxLeadDays: 90,
      durationMinutes: 60,
      slotMinutes: 30,
      minParty: 1,
      maxParty: 4,
      toleranceMinutes: 15,
      confirmation: "manual",
    },
    capacity: { operationalCovers: 30, onlineCovers: 0, walkInCovers: 0 },
  }
  const raceDate = "2032-06-19"
  const pair = await Promise.allSettled([
    drillCasaReservation(request("carrera", "18:00", raceDate), now, "carrera-res"),
    saveCasaOperationsSettings(settingsOff),
  ])
  const dayRace = await db.collection("branches").doc("casa-piu").collection("reservationDays").doc(raceDate).get()
  const occupied = (dayRace.data()?.occupations ?? []).some((row) => row.consuming)
  const online = (await db.collection("branches").doc("casa-piu").collection("settings").doc("operations").get()).data()
    .capacity.onlineCovers
  assert.equal(occupied && online === 0, false)
  assert.equal(pair.some((item) => item.status === "fulfilled"), true)

  const first = await drillCasaReservation(request("idem", "18:00"), now, "idem-1")
  const repeat = await drillCasaReservation(request("idem", "18:00"), now, "idem-2")
  assert.equal(repeat.id, first.id)
  assert.equal(repeat.repeated, true)
})