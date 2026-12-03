import type { Metadata } from "next"
import Link from "next/link"

import { VisitMetricsBoard } from "@/components/features/admin/visit-metrics-board"
import { VisitMetricsPeriodNav } from "@/components/features/admin/visit-metrics-period-nav"
import { Button } from "@/components/ui/button"
import { Heading, Text } from "@/components/ui/typography"
import type { VisitMetricsPeriod } from "@/lib/metrics/period"
import { emptyVisitCounters } from "@/lib/metrics/visit"
import { requireSection } from "@/server/auth/access"
import { readPeriodVisitMetrics, type PeriodVisitMetrics } from "@/server/metrics/visits"

export const instant = false

export const metadata: Metadata = {
  title: "Medicion de pruebas",
  robots: { index: false, follow: false },
}

function parsePeriod(value: string | undefined): VisitMetricsPeriod {
  if (value === "week" || value === "month") return value
  return "day"
}

function visitTotals(snapshot: PeriodVisitMetrics | null) {
  if (!snapshot) return emptyVisitCounters
  const {
    ready: _ready,
    range: _range,
    ...totals
  } = snapshot
  return totals
}

export default async function MetricsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>
}) {
  await requireSection("metricas")
  const { period: periodParam } = await searchParams
  const period = parsePeriod(periodParam)
  const snapshot = await readPeriodVisitMetrics(period).catch(() => null)

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="h-11 self-start px-0">
        <Link href="/admin">Volver al dashboard</Link>
      </Button>
      <header className="flex flex-col gap-3">
        <Heading as="h1" size="h3">
          Medicion de pruebas
        </Heading>
        <Text tone="muted">{snapshot?.range.sublabel ?? "Visitas en el sitio del restaurante"}</Text>
        <VisitMetricsPeriodNav active={period} />
      </header>

      <VisitMetricsBoard
        totals={visitTotals(snapshot)}
        ready={snapshot?.ready ?? false}
        daysInPeriod={snapshot?.range.days.length ?? 1}
        period={period}
      />
    </section>
  )
}