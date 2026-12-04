import type { QuotaRow } from "@/lib/reservations/web-quota"

import type { CasaGraph, CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"

function minutes(value: string) {
  const [hour, minute] = value.split(":").map(Number)
  return hour * 60 + minute
}

function clock(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`
}

function halfHours(opensAt: string, closesAt: string) {
  const rows: string[] = []
  let cursor = minutes(opensAt)
  const end = minutes(closesAt)
  while (cursor < end && rows.length < 48) {
    rows.push(clock(cursor))
    cursor += 30
  }
  return rows
}

function zoneCapacity(graph: CasaGraph, zoneId: string) {
  const seats = graph.tables.filter((table) => table.data.zoneId === zoneId && table.data.active).reduce((sum, table) => sum + table.data.seatsMax, 0)
  return seats || Math.floor((graph.settings?.capacity.onlineCovers ?? 20) / Math.max(1, graph.zones.length))
}

function usedAt(items: CasaReservationItem[], date: string, time: string, zoneId: string) {
  return items
    .filter(
      (item) =>
        item.date === date &&
        item.time === time &&
        item.zoneId === zoneId &&
        (item.status === "confirmed" || item.status === "arrived" || item.status === "pending" || item.status === "reschedule_requested"),
    )
    .reduce((sum, item) => sum + item.partySize, 0)
}

function peopleAt(items: CasaReservationItem[], date: string, time: string, zoneId: string) {
  return items
    .filter((item) => item.date === date && item.time === time && item.zoneId === zoneId && (item.status === "confirmed" || item.status === "arrived"))
    .reduce((sum, item) => sum + item.partySize, 0)
}

/** Mapea las dos primeras zonas de Casa a salón/terraza para reutilizar la grilla visual de Restaurant. */
function casaQuotaRows(graph: CasaGraph, items: CasaReservationItem[], date: string): QuotaRow[] | null {
  const zones = graph.zones.filter((zone) => zone.data.status === "active")
  if (zones.length === 0 || !graph.settings) return null
  const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${date}T12:00:00`).getDay()] ?? "mon"
  const day = graph.settings.week?.[weekday]
  const window = day && !day.closed ? (day.reservations[0] ?? day.service[0]) : null
  if (!window) return null
  const salon = zones[0]
  const terrace = zones[1] ?? zones[0]
  const times = halfHours(window.opensAt, window.closesAt)
  if (times.length === 0) return null
  const salonWeb = zoneCapacity(graph, salon.id)
  const terraceWeb = zoneCapacity(graph, terrace.id)
  return times.map((time) => ({
    time,
    salon: { used: usedAt(items, date, time, salon.id), web: salonWeb },
    terrace: { used: usedAt(items, date, time, terrace.id), web: terraceWeb },
    people: { salon: peopleAt(items, date, time, salon.id), terrace: peopleAt(items, date, time, terrace.id) },
  }))
}

export { casaQuotaRows }