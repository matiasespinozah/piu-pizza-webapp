import Link from "next/link"

import { cn } from "cn"
import type { VisitMetricsPeriod } from "@/lib/metrics/period"

const tabs: { id: VisitMetricsPeriod; label: string }[] = [
  { id: "day", label: "Hoy" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mes" },
]

function VisitMetricsPeriodNav({ active }: { active: VisitMetricsPeriod }) {
  return (
    <nav aria-label="Periodo de medición" className="flex flex-wrap gap-2">
      {tabs.map((tab) => {
        const selected = tab.id === active
        return (
          <Link
            key={tab.id}
            href={tab.id === "day" ? "/admin/metricas" : `/admin/metricas?period=${tab.id}`}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive",
              selected
                ? "border-olive bg-olive text-cream"
                : "border-olive-line bg-surface-raised text-olive hover:border-olive-soft"
            )}
            aria-current={selected ? "page" : undefined}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}

export { VisitMetricsPeriodNav }