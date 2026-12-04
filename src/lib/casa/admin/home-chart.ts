import type { QuotaRow } from "@/lib/reservations/web-quota"

import type { CasaGraph, CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"

import { casaQuotaRows } from "@/lib/casa/admin/quota-rows"

function casaHomeChartRows(graph: CasaGraph | null, items: readonly CasaReservationItem[], today: string): QuotaRow[] | null {
  if (graph?.settings) {
    const quota = casaQuotaRows(graph, [...items], today)
    if (quota && quota.length > 0) return quota
  }
  const confirmed = items.filter((item) => item.date === today && item.status === "confirmed")
  if (confirmed.length === 0) return null
  const byHour = new Map<string, number>()
  for (const item of confirmed) {
    const hour = item.time.slice(0, 2)
    if (!/^\d{2}$/.test(hour)) continue
    byHour.set(hour, (byHour.get(hour) ?? 0) + item.partySize)
  }
  const peak = Math.max(1, ...byHour.values())
  return [...byHour.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([hour, used]) => ({
      time: `${hour}:00`,
      salon: { used, web: peak },
      terrace: { used: 0, web: 0 },
      people: { salon: used, terrace: 0 },
    }))
}

export { casaHomeChartRows }