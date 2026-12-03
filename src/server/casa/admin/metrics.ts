import "server-only"

import { clockToMinutes } from "@/lib/casa/time"
import { requireCasaPermission } from "@/server/casa/authorization/service"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

type Span = { date: string; start: number; end: number; party: number }

const occupying = new Set(["pending", "confirmed", "reschedule_requested", "arrived", "completed"])

function simultaneousCovers(spans: readonly Span[]) {
  const byDate = new Map<string, Span[]>()
  for (const span of spans) {
    const list = byDate.get(span.date) ?? []
    list.push(span)
    byDate.set(span.date, list)
  }
  let peak = 0
  for (const list of byDate.values()) {
    const events: { minute: number; delta: number }[] = []
    for (const span of list) {
      if (span.end <= span.start || span.party <= 0) continue
      events.push({ minute: span.start, delta: span.party })
      events.push({ minute: span.end, delta: -span.party })
    }
    events.sort((left, right) => left.minute - right.minute || left.delta - right.delta)
    let current = 0
    for (const event of events) {
      current += event.delta
      if (current > peak) peak = current
    }
  }
  return peak
}

const pageSize = 40

async function readCasaMetrics(actor: unknown) {
  await requireCasaPermission(actor, "metrics.read")
  assertCasaDataTarget()
  const root = getDb().collection("branches").doc("casa-piu")
  let cursor: { date: string; createdAt: string } | null = null
  let reservations = 0
  let confirmations = 0
  let cancellations = 0
  let served = 0
  let turns = 0
  const spans: Span[] = []
  for (let page = 0; page < 25; page += 1) {
    let query = root.collection("reservations").orderBy("date").orderBy("createdAt", "desc").limit(pageSize)
    if (cursor) query = query.startAfter(cursor.date, cursor.createdAt)
    const snap = await query.get()
    for (const item of snap.docs) {
      const status = String(item.get("status") ?? "")
      const party = typeof item.get("partySize") === "number" ? Number(item.get("partySize")) : 0
      reservations += 1
      if (status === "confirmed" || status === "arrived" || status === "completed") confirmations += 1
      if (status === "cancelled") cancellations += 1
      if (status === "arrived" || status === "completed") {
        served += party
        turns += 1
      }
      const start = typeof item.get("start") === "string" ? item.get("start") : ""
      const duration = typeof item.get("durationMinutes") === "number" ? Number(item.get("durationMinutes")) : 90
      if (occupying.has(status) && /^\d{2}:\d{2}$/.test(String(start)) && duration > 0) {
        const minute = clockToMinutes(String(start))
        spans.push({ date: String(item.get("date") ?? ""), start: minute, end: minute + duration, party })
      }
    }
    if (snap.size < pageSize) break
    const last = snap.docs.at(-1)
    if (!last) break
    cursor = { date: String(last.get("date") ?? ""), createdAt: String(last.get("createdAt") ?? "") }
  }
  const tables = await root.collection("tables").limit(80).get()
  let seats = 0
  let activeTables = 0
  for (const table of tables.docs) {
    if (table.get("active") === false) continue
    const max = table.get("seatsMax")
    if (typeof max !== "number") continue
    seats += max
    activeTables += 1
  }
  const peak = simultaneousCovers(spans)
  return {
    reservations,
    confirmations,
    cancellations,
    served,
    simultaneousOccupancy: seats > 0 ? Math.round((peak / seats) * 100) : null,
    rotation: activeTables > 0 ? turns / activeTables : null,
  }
}

export { readCasaMetrics }
