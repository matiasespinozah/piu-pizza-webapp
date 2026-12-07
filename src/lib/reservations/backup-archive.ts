import ExcelJS from "exceljs"

import { publishReservationWorkbook, type BackupDrive } from "@/lib/reservations/backup-drive"
import { backupFolders, historicalFile, operationalFile } from "@/lib/reservations/backup-folders"
import { addIsoDays, backupCapacity, generatedLabel, planReservationBackup, renderBackupWorkbook, type BackupReservation } from "@/lib/reservations/backup-workbook"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"

const archiveSheetLimit = 1_000_000
const recentDays = 14

const historyHeaders = [
  "Identificador",
  "Creación",
  "Última modificación",
  "Cliente",
  "Contacto",
  "Código",
  "Fecha",
  "Horario",
  "Personas",
  "Zona",
  "Mesa",
  "Estado",
  "Observaciones",
]

const operationalHeaders = ["Fecha", "Hora", "Cliente", "Teléfono", "Personas", "Zona", "Mesa", "Estado", "Código", "Observaciones"]

const statusLabel: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  arrived: "En atención",
  completed: "Finalizada",
  reschedule_requested: "Cambio propuesto",
  rejected: "Rechazada",
  cancelled: "Cancelada",
}

const operationalStatuses = new Set(["pending", "confirmed", "arrived", "completed", "reschedule_requested"])

type ArchiveReservation = {
  id: string
  createdAt: string
  updatedAt: string
  customerName: string
  contact: string
  phone: string
  referenceCode: string
  date: string
  time: string
  partySize: number | null
  zone: string
  table: string
  status: string
  notes: string
}

type ArchiveRead = { complete: true; rows: ArchiveReservation[] } | { complete: false }

type ArchiveLock = { busy: boolean }

type ArchiveSync = {
  ok: boolean
  alert: string | null
  operational: number | null
  historical: number | null
  updatedAt: string | null
}

function plainText(value: string) {
  const text = value.replace(/\r?\n/g, " ").trim()
  if (/^[=+\-@\t\r]/.test(text)) return `'${text}`
  return text
}

function displayDate(isoDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return ""
  return `${match[3]}-${match[2]}-${match[1]}`
}

function instant(value: unknown) {
  if (typeof value === "string") return value
  if (typeof value === "object" && value && "toDate" in value && typeof value.toDate === "function") {
    const date = value.toDate()
    return date instanceof Date ? date.toISOString() : ""
  }
  return ""
}

function text(value: unknown) {
  return typeof value === "string" ? value : ""
}

function zoneOf(value: unknown) {
  if (value === "salon") return "Salón"
  if (value === "terrace") return "Terraza"
  return text(value)
}

function tableOf(value: unknown) {
  if (typeof value === "string") return value
  if (!Array.isArray(value)) return ""
  return value.filter((item) => typeof item === "string").join(", ")
}

function contactOf(phone: string, email: string) {
  return [phone, email].filter(Boolean).join(" · ")
}

function archiveRow(id: string, data: Record<string, unknown>, venue: "restaurant" | "casa"): ArchiveReservation | null {
  const date = text(data.date)
  const status = text(data.status)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !statusLabel[status]) return null
  const phone = text(data.customerPhone)
  const email = text(data.customerEmail)
  return {
    id,
    createdAt: instant(data.createdAt),
    updatedAt: instant(data.updatedAt) || instant(data.createdAt),
    customerName: text(data.customerName),
    contact: contactOf(phone, email),
    phone,
    referenceCode: venue === "casa" ? text(data.publicCode) : text(data.referenceCode),
    date,
    time: venue === "casa" ? text(data.start) : text(data.preferredTime),
    partySize: Number.isInteger(data.partySize) ? (data.partySize as number) : null,
    zone: venue === "casa" ? text(data.zoneName) : zoneOf(data.preferredZone),
    table: venue === "casa" ? tableOf(data.tableIds) : text(data.tableLabel),
    status,
    notes: text(data.notes),
  }
}

function asOperational(row: ArchiveReservation): BackupReservation | null {
  if (!operationalStatuses.has(row.status)) return null
  const zone = row.zone === "Salón" ? "salon" : row.zone === "Terraza" ? "terrace" : null
  return {
    id: row.id,
    date: row.date,
    preferredTime: row.time,
    customerName: row.customerName,
    customerPhone: row.phone,
    partySize: row.partySize,
    preferredZone: zone,
    tableLabel: row.table,
    status: row.status as BackupReservation["status"],
    referenceCode: row.referenceCode,
    notes: row.notes,
  }
}

function recentHistory(rows: ArchiveReservation[], now: Date) {
  const today = todayIsoInSantiago(now)
  const oldest = addIsoDays(today, -recentDays)
  return rows
    .filter((row) => operationalStatuses.has(row.status) && row.date < today && row.date >= oldest)
    .sort((left, right) => right.date.localeCompare(left.date) || right.time.localeCompare(left.time) || left.id.localeCompare(right.id))
}

function planOperationalArchive(rows: ArchiveReservation[], now: Date) {
  const operational = rows.flatMap((row) => {
    const parsed = asOperational(row)
    return parsed ? [parsed] : []
  })
  const plan = planReservationBackup(operational, now)
  if (!plan.ok) return plan
  const used = new Set([...plan.today, ...plan.tomorrow].map((item) => item.id))
  const recent: BackupReservation[] = []
  for (const row of recentHistory(rows, now)) {
    if (used.has(row.id)) continue
    if (used.size >= backupCapacity) break
    const parsed = asOperational(row)
    if (!parsed) continue
    used.add(row.id)
    recent.push(parsed)
  }
  return { ...plan, recent, total: used.size, zones: new Map(rows.map((row) => [row.id, row.zone])) }
}

function mergeArchive(previous: ArchiveReservation[], incoming: ArchiveReservation[]) {
  const byId = new Map<string, ArchiveReservation>()
  for (const row of previous) byId.set(row.id, row)
  for (const row of incoming) {
    const current = byId.get(row.id)
    if (!current || row.updatedAt >= current.updatedAt) byId.set(row.id, row)
  }
  return [...byId.values()].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
}

function splitArchive(rows: ArchiveReservation[], limit = archiveSheetLimit) {
  const sheets: ArchiveReservation[][] = []
  for (let index = 0; index < rows.length; index += limit) sheets.push(rows.slice(index, index + limit))
  return sheets.length > 0 ? sheets : [[]]
}

function prepareSheet(sheet: ExcelJS.Worksheet, labels: string[], widths: number[], now: Date) {
  sheet.views = [{ state: "frozen", ySplit: 2 }]
  sheet.columns = widths.map((width) => ({ width }))
  sheet.mergeCells(1, 1, 1, labels.length)
  const stamp = sheet.getCell(1, 1)
  stamp.value = generatedLabel(now)
  stamp.font = { italic: true, color: { argb: "FF3E4B24" } }
  const header = sheet.getRow(2)
  labels.forEach((label, index) => {
    const cell = header.getCell(index + 1)
    cell.value = label
    cell.font = { bold: true, color: { argb: "FFF6F1E4" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3E4B24" } }
  })
  header.height = 22
}

function finishFilter(sheet: ExcelJS.Worksheet, labels: string[]) {
  const last = Math.max(sheet.rowCount, 2)
  sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: last, column: labels.length } }
}

function addOperationalSheet(workbook: ExcelJS.Workbook, name: string, rows: BackupReservation[], zones: Map<string, string>, now: Date) {
  const sheet = workbook.addWorksheet(name)
  prepareSheet(sheet, operationalHeaders, [14, 10, 28, 18, 12, 16, 18, 20, 14, 42], now)
  for (const item of rows) {
    const zone = zones.get(item.id) || (item.preferredZone === "salon" ? "Salón" : item.preferredZone === "terrace" ? "Terraza" : "")
    const row = sheet.addRow([
      displayDate(item.date),
      plainText(item.preferredTime),
      plainText(item.customerName),
      plainText(item.customerPhone),
      item.partySize,
      plainText(zone),
      plainText(item.tableLabel),
      statusLabel[item.status] ?? "",
      plainText(item.referenceCode),
      plainText(item.notes),
    ])
    row.getCell(4).numFmt = "@"
  }
  if (rows.length === 0) sheet.addRow(["Sin reservas en esta hoja."])
  finishFilter(sheet, operationalHeaders)
}

function addHistorySheet(workbook: ExcelJS.Workbook, name: string, rows: ArchiveReservation[], now: Date) {
  const sheet = workbook.addWorksheet(name)
  prepareSheet(sheet, historyHeaders, [34, 22, 22, 28, 36, 14, 14, 10, 12, 16, 18, 20, 42], now)
  for (const item of rows) {
    const row = sheet.addRow([
      item.id,
      plainText(item.createdAt),
      plainText(item.updatedAt),
      plainText(item.customerName),
      plainText(item.contact),
      plainText(item.referenceCode),
      displayDate(item.date),
      plainText(item.time),
      item.partySize,
      plainText(item.zone),
      plainText(item.table),
      statusLabel[item.status] ?? plainText(item.status),
      plainText(item.notes),
    ])
    row.getCell(5).numFmt = "@"
  }
  if (rows.length === 0) sheet.addRow(["Sin reservas en esta hoja."])
  finishFilter(sheet, historyHeaders)
}

async function renderOperationalArchive(
  plan: { today: BackupReservation[]; tomorrow: BackupReservation[]; pending: BackupReservation[]; recent: BackupReservation[]; zones: Map<string, string> },
  now: Date,
) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "PIÙ Pizza & Dolce"
  workbook.created = now
  addOperationalSheet(workbook, "Hoy", plan.today, plan.zones, now)
  addOperationalSheet(workbook, "Mañana", plan.tomorrow, plan.zones, now)
  addOperationalSheet(workbook, "Pendientes", plan.pending, plan.zones, now)
  addOperationalSheet(workbook, "Historial reciente", plan.recent, plan.zones, now)
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

async function renderHistoricalArchive(rows: ArchiveReservation[], now: Date, sheetLimit = archiveSheetLimit) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "PIÙ Pizza & Dolce"
  workbook.created = now
  splitArchive(rows, sheetLimit).forEach((sheet, index) => {
    addHistorySheet(workbook, index === 0 ? "Reservas" : `Reservas ${index + 1}`, sheet, now)
  })
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

function cellText(value: ExcelJS.CellValue) {
  if (typeof value === "string" || typeof value === "number") return String(value)
  return ""
}

async function readHistoricalArchive(bytes: Buffer): Promise<ArchiveReservation[]> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(new Uint8Array(bytes) as never)
  const rows: ArchiveReservation[] = []
  workbook.eachSheet((sheet) => {
    if (!sheet.name.startsWith("Reservas")) return
    sheet.eachRow((row, index) => {
      if (index < 3) return
      const id = cellText(row.getCell(1).value)
      if (!id || id.startsWith("Sin reservas")) return
      rows.push({
        id,
        createdAt: cellText(row.getCell(2).value),
        updatedAt: cellText(row.getCell(3).value),
        customerName: cellText(row.getCell(4).value),
        contact: cellText(row.getCell(5).value),
        phone: cellText(row.getCell(5).value).split(" · ")[0] ?? "",
        referenceCode: cellText(row.getCell(6).value),
        date: cellText(row.getCell(7).value).split("-").reverse().join("-"),
        time: cellText(row.getCell(8).value),
        partySize: Number.isInteger(row.getCell(9).value) ? Number(row.getCell(9).value) : null,
        zone: cellText(row.getCell(10).value),
        table: cellText(row.getCell(11).value),
        status: Object.entries(statusLabel).find(([, label]) => label === cellText(row.getCell(12).value))?.[0] ?? cellText(row.getCell(12).value),
        notes: cellText(row.getCell(13).value),
      })
    })
  })
  return rows
}

async function currentBytes(drive: BackupDrive, name: string) {
  const files = await drive.list(name)
  const current = files[0]
  if (!current) return null
  return drive.download(current.id)
}

async function holdFile(lock: ArchiveLock, run: () => Promise<ArchiveSync>): Promise<ArchiveSync> {
  if (lock.busy) return { ok: false, alert: "concurrent_update", operational: null, historical: null, updatedAt: null }
  lock.busy = true
  try {
    return await run()
  } finally {
    lock.busy = false
  }
}

type ArchivePageDoc = { id: string; data: () => Record<string, unknown> }

async function readVenueArchive(
  loadPage: (cursor: ArchivePageDoc | null) => Promise<{ size: number; docs: ArchivePageDoc[] }>,
  venue: "restaurant" | "casa",
): Promise<ArchiveRead> {
  const rows: ArchiveReservation[] = []
  let cursor: ArchivePageDoc | null = null
  for (let page = 0; page < 5000; page += 1) {
    const snap = await loadPage(cursor)
    for (const doc of snap.docs) {
      const parsed = archiveRow(doc.id, doc.data(), venue)
      if (parsed) rows.push(parsed)
    }
    if (snap.size < 200) return { complete: true, rows }
    if (rows.length >= archiveSheetLimit) return { complete: false }
    cursor = snap.docs.at(-1) ?? null
  }
  return { complete: false }
}

async function syncVenueArchive(input: {
  venue: "restaurant" | "casa"
  read: () => Promise<ArchiveRead>
  drive: BackupDrive
  now?: Date
  lock: ArchiveLock
  historicalLock?: ArchiveLock
  sheetLimit?: number
  operational?: boolean
  historical?: boolean
}): Promise<ArchiveSync> {
  const writeOperational = input.operational !== false
  const writeHistorical = input.historical !== false
  const now = input.now ?? new Date()
  let read: ArchiveRead
  try {
    read = await input.read()
  } catch {
    return { ok: false, alert: "read_failed", operational: null, historical: null, updatedAt: null }
  }
  if (!read.complete) return { ok: false, alert: "incomplete_read", operational: null, historical: null, updatedAt: null }
  const operationalPlan = planOperationalArchive(read.rows, now)
  let operationalCount: number | null = null
  let historicalCount: number | null = null
  let alert: string | null = null
  if (writeOperational) {
    if (!operationalPlan.ok) alert = operationalPlan.alert
    else {
      const bytes = input.venue === "restaurant" ? await renderBackupWorkbook(operationalPlan, now) : await renderOperationalArchive(operationalPlan, now)
      const published = await holdFile(input.lock, () =>
        publishReservationWorkbook(input.drive, bytes, {
          file: operationalFile[input.venue],
          previous: operationalFile[input.venue].replace(".xlsx", ".anterior.xlsx"),
        }).then((result) =>
          result.ok
            ? { ok: true, alert: null, operational: operationalPlan.total, historical: null, updatedAt: now.toISOString() }
            : { ok: false, alert: result.alert, operational: operationalPlan.total, historical: null, updatedAt: null },
        ),
      )
      operationalCount = published.operational
      if (!published.ok) alert = published.alert
    }
  }
  if (writeHistorical) {
    const historicalLock = input.historicalLock ?? input.lock
    const published = await holdFile(historicalLock, async () => {
      try {
        const previous = await currentBytes(input.drive, historicalFile[input.venue])
        const historical = mergeArchive(previous ? await readHistoricalArchive(previous) : [], read.rows)
        const bytes = await renderHistoricalArchive(historical, now, input.sheetLimit)
        const result = await publishReservationWorkbook(input.drive, bytes, {
          file: historicalFile[input.venue],
          previous: historicalFile[input.venue].replace(".xlsx", ".anterior.xlsx"),
        })
        return result.ok
          ? { ok: true, alert: null, operational: null, historical: historical.length, updatedAt: now.toISOString() }
          : { ok: false, alert: result.alert, operational: null, historical: historical.length, updatedAt: null }
      } catch {
        return { ok: false, alert: "read_failed", operational: null, historical: null, updatedAt: null }
      }
    })
    historicalCount = published.historical
    if (!published.ok) alert = published.alert
  }
  return {
    ok: alert === null,
    alert,
    operational: operationalCount,
    historical: historicalCount,
    updatedAt: alert === null ? now.toISOString() : null,
  }
}

export {
  archiveRow,
  archiveSheetLimit,
  backupFolders,
  historicalFile,
  mergeArchive,
  operationalFile,
  planOperationalArchive,
  readHistoricalArchive,
  readVenueArchive,
  renderHistoricalArchive,
  renderOperationalArchive,
  splitArchive,
  syncVenueArchive,
}
export type { ArchiveLock, ArchiveRead, ArchiveReservation, ArchiveSync }
