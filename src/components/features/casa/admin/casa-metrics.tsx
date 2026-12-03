"use client"

import { useEffect, useState } from "react"

import { Heading, Text } from "@/components/ui/typography"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

type Metrics = {
  reservations: number
  confirmations: number
  cancellations: number
  served: number
  simultaneousOccupancy: number | null
  rotation: number | null
}

function amount(value: number | null) {
  if (value === null) return "—"
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 }).format(value)
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-olive-line bg-surface-raised px-4 py-4">
      <dt className="text-sm text-olive-muted">{label}</dt>
      <dd className="font-heading text-3xl font-extrabold text-olive">{value}</dd>
    </div>
  )
}

function CasaMetricsBoard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let gone = false
    fetch("/admin/casa/metrics", { headers: { [casaRequestHeader]: casaRequestValue } })
      .then(async (response) => {
        const body = (await response.json()) as Metrics & { ok?: boolean }
        if (!response.ok || !body.ok) throw new Error(response.status === 403 ? "No tienes permiso para las métricas." : "No se pudieron leer las métricas.")
        if (!gone) setMetrics(body)
      })
      .catch((caught: unknown) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "No se pudieron leer las métricas.")
      })
    return () => {
      gone = true
    }
  }, [])

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Heading as="h1" size="h3">Métricas</Heading>
        <Text tone="muted">Reservas de Casa PIÙ. No incluye las del restaurante.</Text>
      </header>
      {error ? <p className="rounded-xl bg-olive-hover px-4 py-3 text-base">{error}</p> : null}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Figure label="Reservas" value={String(metrics?.reservations ?? 0)} />
        <Figure label="Confirmaciones" value={String(metrics?.confirmations ?? 0)} />
        <Figure label="Cancelaciones" value={String(metrics?.cancellations ?? 0)} />
        <Figure label="Personas atendidas" value={String(metrics?.served ?? 0)} />
        <Figure label="Ocupación simultánea" value={metrics?.simultaneousOccupancy === null || metrics?.simultaneousOccupancy === undefined ? "—" : `${metrics.simultaneousOccupancy} %`} />
        <Figure label="Rotación de mesas" value={amount(metrics?.rotation ?? null)} />
      </dl>
    </section>
  )
}

export { CasaMetricsBoard }
