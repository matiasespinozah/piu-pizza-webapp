import { Heading, Text } from "@/components/ui/typography"

function formatAmount(value: number | null) {
  if (value === null) return "—"
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 }).format(value)
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-olive-line bg-surface-raised px-4 py-4">
      <dt className="text-sm text-olive-muted">{label}</dt>
      <dd className="font-heading text-3xl font-extrabold text-olive">{value}</dd>
      {hint ? <dd className="mt-1 text-xs text-olive-muted">{hint}</dd> : null}
    </div>
  )
}

type CasaOperationsMetrics = {
  reservations: number
  confirmations: number
  cancellations: number
  served: number
  simultaneousOccupancy: number | null
  rotation: number | null
}

function CasaOperationsMetricsBoard({ metrics, ready }: { metrics: CasaOperationsMetrics | null; ready: boolean }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading as="h2" size="h4">
        Operación de reservas
      </Heading>
      <Text size="sm" tone="muted">
        Totales sobre las reservas almacenadas en Casa PIÙ (muestreo paginado en el servidor).
      </Text>
      {!ready ? (
        <p className="rounded-xl bg-olive-hover px-4 py-3 text-base">En este entorno no hay lectura a Firestore de Casa.</p>
      ) : null}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Figure label="Reservas" value={String(metrics?.reservations ?? 0)} />
        <Figure label="Confirmaciones" value={String(metrics?.confirmations ?? 0)} />
        <Figure label="Cancelaciones" value={String(metrics?.cancellations ?? 0)} />
        <Figure label="Personas atendidas" value={String(metrics?.served ?? 0)} />
        <Figure
          label="Ocupación simultánea (pico)"
          value={metrics?.simultaneousOccupancy === null || metrics?.simultaneousOccupancy === undefined ? "—" : `${metrics.simultaneousOccupancy} %`}
        />
        <Figure label="Rotación de mesas" value={formatAmount(metrics?.rotation ?? null)} />
      </dl>
    </section>
  )
}

export { CasaOperationsMetricsBoard }
export type { CasaOperationsMetrics }