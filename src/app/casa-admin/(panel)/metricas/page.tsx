import type { Metadata } from "next"
import Link from "next/link"

import { CasaVisitMetricsBoard } from "@/components/features/casa/admin/casa-visit-metrics-board"
import { CasaMetricsPeriodNav } from "@/components/features/casa/admin/casa-metrics-period-nav"
import { CasaOperationsMetricsBoard } from "@/components/features/casa/admin/casa-operations-metrics-board"
import { Button } from "@/components/ui/button"
import { Heading, Text } from "@/components/ui/typography"
import type { VisitMetricsPeriod } from "@/lib/metrics/period"
import { emptyVisitCounters } from "@/lib/metrics/visit"
import { readCasaMetrics } from "@/server/casa/admin/metrics"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { readPeriodCasaVisitMetrics } from "@/server/casa/metrics/period"

export const instant = false

export const metadata: Metadata = { title: "Medicion de pruebas", robots: { index: false, follow: false } }

function parsePeriod(value: string | undefined): VisitMetricsPeriod {
  if (value === "week" || value === "month") return value
  return "day"
}

export default async function CasaMetricasPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireCasaSection("metricas")
  const identity = await readCasaSession()
  const { period: periodParam } = await searchParams
  const period = parsePeriod(periodParam)
  const [visitSnapshot, operations] = identity
    ? await Promise.all([readPeriodCasaVisitMetrics(period).catch(() => null), readCasaMetrics(identity).catch(() => null)])
    : [null, null]
  const visitTotals = visitSnapshot
    ? {
        homeOpens: visitSnapshot.homeOpens,
        homeSeconds: visitSnapshot.homeSeconds,
        cartaOpens: visitSnapshot.cartaOpens,
        cartaSeconds: visitSnapshot.cartaSeconds,
        reservationOpens: visitSnapshot.reservationOpens,
        reservationSeconds: visitSnapshot.reservationSeconds,
        reservationReached: visitSnapshot.reservationReached,
        reservationSaved: visitSnapshot.reservationSaved,
        reservationSavedSeconds: visitSnapshot.reservationSavedSeconds,
        reservationSavedSamples: visitSnapshot.reservationSavedSamples,
      }
    : emptyVisitCounters

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="h-11 self-start px-0">
        <Link href="/casa-admin">Volver al dashboard</Link>
      </Button>
      <header className="flex flex-col gap-3">
        <Heading as="h1" size="h3">
          Medicion de pruebas
        </Heading>
        <Text tone="muted">{visitSnapshot?.range.sublabel ?? "Visitas públicas de Casa PIÙ (cuando el sitio esté abierto)"}</Text>
        <CasaMetricsPeriodNav active={period} />
      </header>

      <CasaOperationsMetricsBoard metrics={operations} ready={Boolean(operations)} />

      <CasaVisitMetricsBoard
        totals={visitTotals}
        ready={visitSnapshot?.ready ?? false}
        daysInPeriod={visitSnapshot?.range.days.length ?? 1}
        period={period}
      />
    </section>
  )
}