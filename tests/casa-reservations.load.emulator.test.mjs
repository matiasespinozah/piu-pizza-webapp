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
const db = getDb()
const metrics = []

function key(label) {
  return createHash("sha256").update(String(label)).digest("hex")
}

function addDays(iso, days) {
  const anchor = new Date(`${iso}T12:00:00.000Z`)
  anchor.setUTCDate(anchor.getUTCDate() + days)
  return anchor.toISOString().slice(0, 10)
}

function openDay() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function request(label, date, time) {
  return {
    idempotencyKey: key(label),
    date,
    time,
    partySize: 2,
    zoneId: "zona-carga",
    customerName: "Ana Prueba",
    customerPhone: "+56911111111",
    customerEmail: "",
    notes: "Carga ficticia.",
  }
}

function casa(collection) {
  return db.collection("branches").doc("casa-piu").collection(collection)
}

function summarise(name, n, sameDate, results) {
  const latencies = []
  let ok = 0
  const reasons = new Map()
  for (const item of results) {
    if (item.status === "fulfilled") {
      ok += 1
      latencies.push(item.value.ms)
    } else {
      const error = item.reason
      const reason =
        error instanceof CasaDataError ? (error.reason ? `${error.code}/${error.reason}` : error.code) : error?.name ?? "error"
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
    }
  }
  latencies.sort((a, b) => a - b)
  const avg = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0
  const p95 = latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] : 0
  const row = {
    name,
    n,
    sameDate,
    ok,
    rejected: n - ok,
    reasons: Object.fromEntries(reasons),
    latencyMs: { min: latencies[0] ?? 0, avg: Math.round(avg), p95: Math.round(p95), max: latencies[latencies.length - 1] ?? 0 },
  }
  metrics.push(row)
  return row
}

async function burst(n, { sameDate, baseDate, spreadDates, dateOffset = 0 }) {
  const jobs = Array.from({ length: n }, (_, index) => {
    const date = spreadDates ? addDays("2032-06-18", dateOffset + index) : baseDate
    const time = "18:00"
    const label = `${sameDate ? "same" : spreadDates ? "dates" : "times"}-${n}-${index}`
    return (async () => {
      const t0 = performance.now()
      const value = await drillCasaReservation(request(label, date, time), now, `load-${label}`)
      return { ms: performance.now() - t0, id: value.id, date }
    })()
  })
  const results = await Promise.allSettled(jobs)
  return summarise(sameDate ? `misma-fecha-${n}` : spreadDates ? `fechas-distintas-${n}` : `horarios-distintos-${n}`, n, sameDate, results)
}

async function setupTables(count) {
  await resetCasaBranch()
  await createCasaZone("zona-carga", {
    name: "Carga",
    description: null,
    sortOrder: 1,
    status: "active",
    onlineReservable: true,
  })
  for (let index = 0; index < count; index += 1) {
    await createCasaTable(`mesa-carga-${index}`, {
      zoneId: "zona-carga",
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
      maxLeadDays: 120,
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

test("carga acotada 10/25/50 y rechazo al 81.º cupo del día", async () => {
  const baseDate = "2032-06-18"
  for (const n of [10, 25, 50]) {
    await setupTables(60)
    const same = await burst(n, { sameDate: true, baseDate, spreadDates: false })
    assert.equal(same.ok + same.rejected, n)
    assert.ok(same.ok >= 1, JSON.stringify(same))
    const day = await casa("reservationDays").doc(baseDate).get()
    const consuming = (day.data()?.occupations ?? []).filter((item) => item.consuming)
    assert.equal(consuming.length, same.ok)
    const tables = consuming.flatMap((item) => item.tableIds)
    assert.equal(new Set(tables).size, tables.length)
  }

  await setupTables(60)
  let spreadCursor = 1
  for (const n of [10, 25, 50]) {
    const spread = await burst(n, { sameDate: false, baseDate: "", spreadDates: true, dateOffset: spreadCursor })
    spreadCursor += n + 1
    assert.equal(spread.ok + spread.rejected, n)
    assert.ok(spread.ok >= (n === 10 ? 8 : 1), JSON.stringify(spread))
  }

  await resetCasaBranch()
  await createCasaZone("zona-tope", {
    name: "Tope",
    description: null,
    sortOrder: 1,
    status: "active",
    onlineReservable: true,
  })
  await createCasaTable("mesa-tope", {
    zoneId: "zona-tope",
    label: "1",
    seatsMin: 1,
    seatsMax: 4,
    active: true,
    onlineReservable: true,
    combinable: false,
    sortOrder: 1,
    notes: "",
  })
  const day = openDay()
  await saveCasaOperationsSettings({
    timeZone: "America/Santiago",
    configured: true,
    availability: "ready",
    week: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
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
    capacity: { operationalCovers: 4, onlineCovers: 4, walkInCovers: 0 },
  })
  const fullDate = "2032-06-30"
  const occupations = Array.from({ length: 80 }, (_, index) => ({
    reservationId: `carga-${index}`,
    tableIds: ["mesa-tope"],
    zoneId: "zona-tope",
    date: fullDate,
    startMin: 10 * 60 + index,
    endMin: 11 * 60 + index,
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
  const before = (await casa("reservations").get()).size
  await assert.rejects(
    () =>
      drillCasaReservation(
        {
          idempotencyKey: key("carga-81"),
          date: fullDate,
          time: "18:00",
          partySize: 2,
          zoneId: "zona-tope",
          customerName: "Ana Prueba",
          customerPhone: "+56911111111",
          customerEmail: "",
          notes: "",
        },
        now,
        "carga-81",
      ),
    (error) => error instanceof CasaDataError && error.reason === "day",
  )
  assert.equal((await casa("reservations").get()).size, before)
  assert.equal(metrics.length >= 6, true)
  console.log("CASA_LOAD_METRICS", JSON.stringify(metrics))
})