import { formatVisitDate, previousIso, todayIsoInSantiago, weekdayOf } from "@/lib/reservations/schedule"

type VisitMetricsPeriod = "day" | "week" | "month"

type VisitMetricsRange = {
  period: VisitMetricsPeriod
  from: string
  to: string
  /** Días civiles incluidos (desde `from` hasta `to`). */
  days: string[]
  label: string
  sublabel: string
}

function addIsoDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function isoDaysInclusive(from: string, to: string) {
  if (from > to) return [] as string[]
  const out: string[] = []
  let cursor = from
  while (cursor <= to) {
    out.push(cursor)
    cursor = addIsoDays(cursor, 1)
  }
  return out
}

function mondayOnOrBefore(isoDate: string) {
  let cursor = isoDate
  while (weekdayOf(cursor) !== "mon") cursor = previousIso(cursor)
  return cursor
}

function monthStart(isoDate: string) {
  const [year, month] = isoDate.split("-")
  return `${year}-${month}-01`
}

function visitMetricsRange(period: VisitMetricsPeriod, anchor = todayIsoInSantiago()): VisitMetricsRange {
  if (period === "day") {
    return {
      period,
      from: anchor,
      to: anchor,
      days: [anchor],
      label: "Hoy",
      sublabel: formatVisitDate(anchor),
    }
  }
  if (period === "week") {
    const from = mondayOnOrBefore(anchor)
    const days = isoDaysInclusive(from, anchor)
    return {
      period,
      from,
      to: anchor,
      days,
      label: "Semana",
      sublabel: `${formatVisitDate(from)} – ${formatVisitDate(anchor)} · ${days.length} días`,
    }
  }
  const from = monthStart(anchor)
  const days = isoDaysInclusive(from, anchor)
  return {
    period,
    from,
    to: anchor,
    days,
    label: "Mes",
    sublabel: `${formatVisitDate(from)} – ${formatVisitDate(anchor)} · ${days.length} días`,
  }
}

function averagePerDay(total: number, daysInPeriod: number) {
  if (daysInPeriod <= 0 || total <= 0) return 0
  return Math.round((total / daysInPeriod) * 10) / 10
}

export { addIsoDays, averagePerDay, isoDaysInclusive, visitMetricsRange }
export type { VisitMetricsPeriod, VisitMetricsRange }