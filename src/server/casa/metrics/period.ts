import "server-only"

import { cacheLife } from "next/cache"

import { firebaseDataAccessEnabled } from "@/lib/firebase/access"
import { sumVisitCounters } from "@/lib/metrics/aggregate"
import { metricsCacheLife } from "@/lib/metrics/cache"
import type { VisitMetricsPeriod, VisitMetricsRange } from "@/lib/metrics/period"
import { visitMetricsRange } from "@/lib/metrics/period"
import { emptyVisitCounters, type VisitCounters } from "@/lib/metrics/visit"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

type PeriodCasaVisitMetrics = VisitCounters & {
  ready: boolean
  range: VisitMetricsRange
}

function count(value: unknown) {
  return typeof value === "number" && value > 0 ? value : 0
}

function parseDayCounters(data: Record<string, unknown> | undefined): VisitCounters {
  return {
    homeOpens: count(data?.homeOpens),
    homeSeconds: count(data?.homeSeconds),
    cartaOpens: count(data?.cartaOpens),
    cartaSeconds: count(data?.cartaSeconds),
    reservationOpens: count(data?.reservationOpens),
    reservationSeconds: count(data?.reservationSeconds),
    reservationReached: count(data?.reservationReached),
    reservationSaved: count(data?.reservationSaved),
    reservationSavedSeconds: count(data?.reservationSavedSeconds),
    reservationSavedSamples: count(data?.reservationSavedSamples),
  }
}

const dayReadChunk = 10

async function readCasaDayCountersBatch(days: readonly string[]): Promise<VisitCounters[]> {
  if (days.length === 0) return []
  assertCasaDataTarget()
  const db = getDb()
  const counters: VisitCounters[] = []
  for (let index = 0; index < days.length; index += dayReadChunk) {
    const chunk = days.slice(index, index + dayReadChunk)
    const refs = chunk.map((day) => db.collection("branches").doc("casa-piu").collection("metricsDays").doc(day))
    const snaps = await db.getAll(...refs)
    for (const snap of snaps) counters.push(parseDayCounters(snap.data()))
  }
  return counters
}

async function readPeriodCasaVisitMetrics(period: VisitMetricsPeriod, now = new Date()): Promise<PeriodCasaVisitMetrics> {
  "use cache"
  cacheLife(metricsCacheLife)
  const range = visitMetricsRange(period, todayIsoInSantiago(now))
  if (!firebaseDataAccessEnabled()) {
    return { ...emptyVisitCounters, ready: false, range }
  }
  try {
    assertCasaDataTarget()
  } catch {
    return { ...emptyVisitCounters, ready: false, range }
  }
  const days = await readCasaDayCountersBatch(range.days)
  const totals = sumVisitCounters(days)
  return { ...totals, ready: true, range }
}

export { readPeriodCasaVisitMetrics }
export type { PeriodCasaVisitMetrics }