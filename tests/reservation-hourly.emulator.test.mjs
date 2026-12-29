import test from "node:test"
import assert from "node:assert/strict"

import { readCasaArchive } from "@/server/casa/archive"
import { readRestaurantArchive } from "@/server/reservations/archive"
import { historicalFile, operationalFile, readHistoricalArchive } from "@/lib/reservations/backup-archive"
import { backupFileName } from "@/lib/reservations/backup-drive"
import { runHourlyBackups } from "@/lib/reservations/backup-hourly"
import { getDb } from "@/server/firebase/firestore"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")

const now = new Date("2031-04-03T15:00:00.000Z")

function memoryDrive() {
  const files = new Map()
  let sequence = 0
  return {
    files,
    async list(name) {
      return [...files.values()].filter((file) => file.name === name)
    },
    async create(name, bytes) {
      sequence += 1
      const file = { id: `file-${sequence}`, name, bytes: Buffer.from(bytes), createdTime: `2031-04-03T15:00:0${sequence}Z` }
      files.set(file.id, file)
      return file
    },
    async update(id, bytes) {
      files.get(id).bytes = Buffer.from(bytes)
    },
    async download(id) {
      return Buffer.from(files.get(id).bytes)
    },
  }
}

test("la corrida horaria actualiza cada archivo por separado y conserva el histórico", async () => {
  const db = getDb()
  const restaurant = {
    date: "2031-04-03",
    status: "confirmed",
    customerName: "Hora",
    customerPhone: "+56928873619",
    referenceCode: "PIU-HORA",
    preferredTime: "13:00",
    partySize: 2,
    preferredZone: "salon",
    tableLabel: "Mesa 1",
    notes: "",
    createdAt: "2031-04-01T00:00:00.000Z",
    updatedAt: "2031-04-01T00:00:00.000Z",
  }
  const gone = { ...restaurant, referenceCode: "PIU-GONE", customerName: "Antes" }
  const casa = {
    date: "2031-04-03",
    status: "pending",
    customerName: "Casa Hora",
    customerPhone: "+56927214013",
    publicCode: "CASA-HORA",
    start: "14:00",
    partySize: 2,
    zoneName: "Sala",
    tableIds: ["mesa-1"],
    notes: "",
    createdAt: "2031-04-01T00:00:00.000Z",
    updatedAt: "2031-04-01T00:00:00.000Z",
  }
  await db.collection("reservations").doc("hora-restaurant").set(restaurant)
  await db.collection("reservations").doc("hora-gone").set(gone)
  await db.collection("branches").doc("casa-piu").collection("reservations").doc("hora-casa").set(casa)
  const before = (await db.collection("reservations").doc("hora-restaurant").get()).data()
  const restaurantDrive = memoryDrive()
  const casaDrive = memoryDrive()
  const historyLock = { busy: false }
  const casaLock = { busy: false }
  const casaHistoryLock = { busy: false }
  const target = {
    db,
    drive: restaurantDrive,
    now,
    restaurantHistory: {
      folderId: "simulado-restaurant",
      drive: restaurantDrive,
      read: readRestaurantArchive,
      lock: historyLock,
      historicalLock: historyLock,
    },
    casa: {
      folderId: "simulado-casa",
      drive: casaDrive,
      read: readCasaArchive,
      lock: casaLock,
      historicalLock: casaHistoryLock,
    },
  }
  const first = await runHourlyBackups(target)
  assert.equal(first.operational.ok, true)
  assert.equal(first.restaurantHistory.ok, true)
  assert.equal(first.casa.ok, false)
  assert.equal(first.casa.alert, "casa_closed")
  assert.equal([...restaurantDrive.files.values()].some((file) => file.name === backupFileName), true)
  assert.equal([...restaurantDrive.files.values()].some((file) => file.name === "Reservas_Restaurant_PIU.xlsx"), false)
  assert.equal(casaDrive.files.size, 0)
  await db.collection("reservations").doc("hora-gone").delete()
  const second = await runHourlyBackups(target)
  assert.equal(second.restaurantHistory.ok, true)
  const history = await readHistoricalArchive([...restaurantDrive.files.values()].find((file) => file.name === historicalFile.restaurant).bytes)
  assert.equal(history.some((item) => item.id === "hora-gone"), true)
  assert.deepEqual((await db.collection("reservations").doc("hora-restaurant").get()).data(), before)
  const previousCasa = process.env.PIU_CASA_PRODUCTION
  process.env.PIU_CASA_PRODUCTION = "on"
  const casaOpen = await runHourlyBackups(target)
  assert.equal(casaOpen.casa.ok, true)
  assert.equal([...casaDrive.files.values()].some((file) => file.name === operationalFile.casa), true)
  const isolated = await runHourlyBackups({
    ...target,
    casa: { ...target.casa, read: async () => { throw new Error("casa") } },
  })
  assert.equal(isolated.casa.ok, false)
  assert.equal(isolated.operational.ok, true)
  assert.equal(isolated.restaurantHistory.ok, true)
  if (previousCasa === undefined) delete process.env.PIU_CASA_PRODUCTION
  else process.env.PIU_CASA_PRODUCTION = previousCasa
  const saved = Buffer.from([...restaurantDrive.files.values()].find((file) => file.name === historicalFile.restaurant).bytes)
  historyLock.busy = true
  const blocked = await runHourlyBackups(target)
  assert.equal(blocked.restaurantHistory.alert, "concurrent_update")
  assert.equal([...restaurantDrive.files.values()].find((file) => file.name === historicalFile.restaurant).bytes.equals(saved), true)
  historyLock.busy = false
})
