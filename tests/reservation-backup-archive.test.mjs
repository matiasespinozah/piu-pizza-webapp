import test from "node:test"
import assert from "node:assert/strict"

import {
  archiveRow,
  mergeArchive,
  planOperationalArchive,
  readHistoricalArchive,
  renderHistoricalArchive,
} from "@/lib/reservations/backup-archive"
import { backupCapacity } from "@/lib/reservations/backup-workbook"

const now = new Date("2031-04-03T15:00:00.000Z")

function row(id, overrides = {}) {
  const base = archiveRow(
    id,
    {
      date: "2031-04-02",
      status: "confirmed",
      customerName: "Ana",
      customerPhone: "+56911112222",
      customerEmail: "ana@test.cl",
      referenceCode: "PIU-1001",
      preferredTime: "20:00",
      partySize: 2,
      preferredZone: "salon",
      tableLabel: "Mesa 1",
      notes: "",
      createdAt: "2031-04-01T00:00:00.000Z",
      updatedAt: "2031-04-01T00:00:00.000Z",
      ...overrides,
    },
    "restaurant",
  )
  assert.ok(base)
  return base
}

test("el histórico conserva rechazadas y fusiona por id sin duplicar", async () => {
  const older = row("a", { status: "rejected", updatedAt: "2031-04-01T00:00:00.000Z" })
  const newer = row("a", { status: "confirmed", updatedAt: "2031-04-02T00:00:00.000Z" })
  const merged = mergeArchive([older], [newer])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].status, "confirmed")
  const bytes = await renderHistoricalArchive(merged, now)
  const round = await readHistoricalArchive(bytes)
  assert.equal(round.some((item) => item.id === "a" && item.status === "confirmed"), true)
})

test("hoy y mañana siempre entran aunque el total supere 200", () => {
  const today = "2031-04-03"
  const tomorrow = "2031-04-04"
  const rows = []
  for (let index = 0; index < backupCapacity + 5; index += 1) {
    const date = index % 2 === 0 ? today : tomorrow
    rows.push(row(`r-${index}`, { date, preferredTime: `${String(10 + (index % 10)).padStart(2, "0")}:00` }))
  }
  const plan = planOperationalArchive(rows, now)
  assert.equal(plan.ok, true)
  assert.equal(plan.today.length + plan.tomorrow.length, backupCapacity + 5)
  assert.equal(plan.exceeded, true)
})