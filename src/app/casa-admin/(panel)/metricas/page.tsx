import type { Metadata } from "next"

import { CasaMetricsBoard } from "@/components/features/casa/admin/casa-metrics"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Métricas" }

export default async function CasaMetricasPage() {
  await requireCasaSection("metricas")
  return <CasaMetricsBoard />
}
