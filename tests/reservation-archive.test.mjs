import test from "node:test"
import assert from "node:assert/strict"

import ExcelJS from "exceljs"

import { renderBackupWorkbook } from "@/lib/reservations/backup-workbook"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import {
  historicalFile,
  mergeArchive,
  operationalFile,
  readHistoricalArchive,
  renderHistoricalArchive,
  splitArchive,
  syncVenueArchive,
} from "@/lib/reservations/backup-archive"

const now = new Date("2026-11-20T02:30:00.000Z")
const today = todayIsoInSantiago(now)

function row(overrides) {
  return {
    id: "r-1",
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-11-01T12:00:00.000Z",
    customerName: "Ana Soto",
    contact: "+56911112222 · ana@example.test",
    phone: "+56911112222",
    referenceCode: "PIU-2044",
    date: today,
    time: "20:00",
    partySize: 4,
    zone: "Salón",
    table: "Mesa 1",
    status: "confirmed",
    notes: "Coche",
    ...overrides,
  }
}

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
      const file = { id: `file-${sequence}`, name, createdTime: `2026-11-19T00:00:0${sequence}Z`, bytes: Buffer.from(bytes) }
      files.set(file.id, file)
      return file
    },
    async update(id, bytes) {
      const file = files.get(id)
      if (!file) throw Object.assign(new Error("missing"), { status: 404 })
      file.bytes = Buffer.from(bytes)
    },
    async download(id) {
      return Buffer.from(files.get(id).bytes)
    },
  }
}

async function idsOf(bytes) {
  const rows = await readHistoricalArchive(bytes)
  return rows.map((item) => item.id)
}

test("el histórico carga todo, actualiza por identificador y no duplica", async () => {
  const drive = memoryDrive()
  const lock = { busy: false }
  const old = row({ id: "vieja", date: "2026-10-01", status: "cancelled", referenceCode: "PIU-1" })
  const rejected = row({ id: "no", date: today, status: "rejected", time: "18:00" })
  const live = row({ id: "hoy" })
  const yesterday = row({ id: "ayer", date: "2026-11-18", status: "completed", time: "13:00" })
  let source = [old, rejected, live, yesterday, row({ id: "hoy", updatedAt: "2026-11-02T00:00:00.000Z", status: "confirmed" })]
  const first = await syncVenueArchive({ venue: "restaurant", drive, lock, now, read: async () => ({ complete: true, rows: source }) })
  assert.equal(first.ok, true)
  assert.equal(first.historical, 4)
  assert.equal(first.operational, 2)
  const history = [...drive.files.values()].find((file) => file.name === historicalFile.restaurant)
  assert.deepEqual((await idsOf(history.bytes)).sort(), ["ayer", "hoy", "no", "vieja"])
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load([...drive.files.values()].find((file) => file.name === operationalFile.restaurant).bytes)
  assert.equal(workbook.getWorksheet("Hoy").getRow(2).getCell(1).value, "Fecha")
  assert.equal(workbook.getWorksheet("Pendientes").name, "Pendientes")
  assert.equal(workbook.getWorksheet("Historial reciente"), undefined)
  const hoy = JSON.stringify(workbook.getWorksheet("Hoy").getSheetValues())
  assert.equal(hoy.includes("ana@example.test"), false)
  assert.equal(hoy.includes("Cancelada"), false)
  source = source.map((item) => (item.id === "hoy" ? { ...item, status: "arrived", updatedAt: "2026-11-03T00:00:00.000Z" } : item))
  source.push(row({ id: "nueva", referenceCode: "PIU-3000", time: "21:00" }))
  const second = await syncVenueArchive({ venue: "restaurant", drive, lock, now, read: async () => ({ complete: true, rows: source }) })
  assert.equal(second.historical, 5)
  const updated = await readHistoricalArchive([...drive.files.values()].find((file) => file.name === historicalFile.restaurant).bytes)
  assert.equal(updated.filter((item) => item.id === "hoy").length, 1)
  assert.equal(updated.find((item) => item.id === "hoy").status, "arrived")
  assert.equal(updated.find((item) => item.id === "vieja").status, "cancelled")
})

test("más de 200 de hoy igual actualizan el operativo y el histórico conserva lo previo", async () => {
  const drive = memoryDrive()
  const previous = await renderHistoricalArchive([row({ id: "previa" })], now)
  const original = await renderBackupWorkbook(
    { ok: true, today: [], tomorrow: [], pending: [], total: 0, exceeded: false },
    now,
  )
  await drive.create(operationalFile.restaurant, original)
  await drive.create(historicalFile.restaurant, previous)
  const rows = Array.from({ length: 201 }, (_, index) => row({ id: `x-${index}`, referenceCode: `PIU-${index}` }))
  const result = await syncVenueArchive({ venue: "restaurant", drive, lock: { busy: false }, historicalLock: { busy: false }, now, read: async () => ({ complete: true, rows }) })
  assert.equal(result.ok, true)
  assert.equal(result.operational, 201)
  const current = [...drive.files.values()].find((file) => file.name === operationalFile.restaurant)
  assert.notEqual(current.bytes.toString(), original.toString())
  const history = await idsOf([...drive.files.values()].find((file) => file.name === historicalFile.restaurant).bytes)
  assert.equal(history.length, 202)
  assert.equal(history.includes("previa"), true)
})

test("un fallo conserva los archivos y una corrida simultánea no escribe", async () => {
  const drive = memoryDrive()
  const bytes = await renderHistoricalArchive([row({ id: "firme" })], now)
  await drive.create(historicalFile.casa, bytes)
  const failed = await syncVenueArchive({
    venue: "casa",
    drive,
    lock: { busy: false },
    now,
    read: async () => {
      throw new Error("lectura")
    },
  })
  assert.equal(failed.alert, "read_failed")
  assert.deepEqual(await idsOf([...drive.files.values()].find((file) => file.name === historicalFile.casa).bytes), ["firme"])
  const lock = { busy: true }
  const blocked = await syncVenueArchive({ venue: "casa", drive, lock, now, read: async () => ({ complete: true, rows: [row({ id: "otra" })] }) })
  assert.equal(blocked.alert, "concurrent_update")
  assert.deepEqual(await idsOf([...drive.files.values()].find((file) => file.name === historicalFile.casa).bytes), ["firme"])
})

test("el histórico se reparte antes del límite de Excel y Casa no usa el archivo de Restaurant", async () => {
  const sheets = splitArchive([row({ id: "a" }), row({ id: "b" }), row({ id: "c" })], 2)
  assert.equal(sheets.length, 2)
  assert.equal(sheets.flat().length, 3)
  const casa = memoryDrive()
  const restaurant = memoryDrive()
  await syncVenueArchive({
    venue: "casa",
    drive: casa,
    lock: { busy: false },
    now,
    read: async () => ({ complete: true, rows: [row({ id: "casa-1", referenceCode: "CASA-1001", zone: "Sala", table: "mesa-1", contact: "+56922223333" })] }),
  })
  await syncVenueArchive({
    venue: "restaurant",
    drive: restaurant,
    lock: { busy: false },
    now,
    read: async () => ({ complete: true, rows: [row({ id: "rest-1" })] }),
  })
  assert.equal([...casa.files.values()].some((file) => file.name === operationalFile.restaurant), false)
  assert.equal([...restaurant.files.values()].some((file) => file.name === historicalFile.casa), false)
  const casaRows = await readHistoricalArchive([...casa.files.values()].find((file) => file.name === historicalFile.casa).bytes)
  assert.equal(casaRows[0].referenceCode, "CASA-1001")
  assert.equal(casaRows[0].zone, "Sala")
  const casaBook = new ExcelJS.Workbook()
  await casaBook.xlsx.load([...casa.files.values()].find((file) => file.name === operationalFile.casa).bytes)
  assert.equal(casaBook.getWorksheet("Historial reciente").name, "Historial reciente")
  assert.equal(mergeArchive([row({ id: "mismo", status: "pending" })], [row({ id: "mismo", status: "cancelled", updatedAt: "2026-12-01T00:00:00.000Z" })]).length, 1)
})
