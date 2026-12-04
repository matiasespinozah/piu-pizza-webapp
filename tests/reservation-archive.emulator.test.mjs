import test from "node:test"
import assert from "node:assert/strict"

import { readCasaArchive } from "@/server/casa/archive"
import { readRestaurantArchive } from "@/server/reservations/archive"
import { historicalFile, syncVenueArchive } from "@/lib/reservations/backup-archive"
import { getDb } from "@/server/firebase/firestore"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")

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
      const file = { id: `file-${sequence}`, name, bytes: Buffer.from(bytes), createdTime: `2026-11-19T00:00:0${sequence}Z` }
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

test("la lectura del respaldo no modifica las reservas de ningún local", async () => {
  const db = getDb()
  const restaurant = {
    date: "2026-11-19",
    status: "cancelled",
    customerName: "Nilda",
    customerPhone: "+56928873619",
    referenceCode: "PIU-9",
    preferredTime: "19:00",
    partySize: 2,
    preferredZone: "salon",
    tableLabel: "Mesa 4",
    notes: "archivo",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  }
  const casa = {
    date: "2026-11-19",
    status: "rejected",
    customerName: "Casa",
    customerPhone: "+56927214013",
    customerEmail: "casa@example.test",
    publicCode: "CASA-9",
    start: "19:30",
    partySize: 3,
    zoneName: "Sala",
    tableIds: ["mesa-a"],
    notes: "casa",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-02T00:00:00.000Z",
  }
  await db.collection("reservations").doc("archivo-restaurant").set(restaurant)
  await db.collection("branches").doc("casa-piu").collection("reservations").doc("archivo-casa").set(casa)
  const restaurantRead = await readRestaurantArchive()
  const casaRead = await readCasaArchive()
  assert.equal(restaurantRead.complete, true)
  assert.equal(casaRead.complete, true)
  assert.equal(restaurantRead.rows.some((item) => item.id === "archivo-casa"), false)
  assert.equal(casaRead.rows.some((item) => item.id === "archivo-restaurant"), false)
  assert.equal(restaurantRead.rows.find((item) => item.id === "archivo-restaurant").status, "cancelled")
  assert.equal(casaRead.rows.find((item) => item.id === "archivo-casa").referenceCode, "CASA-9")
  const drive = memoryDrive()
  const synced = await syncVenueArchive({ venue: "casa", drive, lock: { busy: false }, read: async () => casaRead })
  assert.equal(synced.ok, true)
  assert.equal([...drive.files.values()].some((file) => file.name === historicalFile.casa), true)
  assert.deepEqual((await db.collection("reservations").doc("archivo-restaurant").get()).data(), restaurant)
  assert.deepEqual((await db.collection("branches").doc("casa-piu").collection("reservations").doc("archivo-casa").get()).data(), casa)
})
