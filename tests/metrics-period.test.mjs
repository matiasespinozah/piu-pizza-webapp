import test from "node:test"
import assert from "node:assert/strict"

import { sumVisitCounters } from "@/lib/metrics/aggregate"
import { averagePerDay, visitMetricsRange } from "@/lib/metrics/period"
import { applyVisit, emptyVisitCounters } from "@/lib/metrics/visit"

test("la semana va del lunes a hoy y el mes desde el día 1", () => {
  const week = visitMetricsRange("week", "2026-12-03")
  assert.equal(week.from, "2026-11-30")
  assert.equal(week.to, "2026-12-03")
  assert.equal(week.days.length, 4)

  const month = visitMetricsRange("month", "2026-12-03")
  assert.equal(month.from, "2026-12-01")
  assert.equal(month.days.length, 3)
})

test("suma varios días y promedia por día", () => {
  const dayOne = applyVisit(emptyVisitCounters, { surface: "home", seconds: 10 })
  const dayTwo = applyVisit(emptyVisitCounters, { surface: "home", seconds: 20 })
  const total = sumVisitCounters([dayOne, dayTwo])
  assert.equal(total.homeOpens, 2)
  assert.equal(total.homeSeconds, 30)
  assert.equal(averagePerDay(5, 3), 1.7)
})