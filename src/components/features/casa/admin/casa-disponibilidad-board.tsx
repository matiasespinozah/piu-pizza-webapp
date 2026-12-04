"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { QuotaGrid, QuotaLegend } from "@/components/features/admin/quota-board"
import { CasaAvailabilityRefresh } from "@/components/features/casa/admin/casa-availability-refresh"
import { Button } from "@/components/ui/button"
import { Heading } from "@/components/ui/typography"
import { loadCasaDesk, type CasaGraph, type CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"
import { casaQuotaRows } from "@/lib/casa/admin/quota-rows"

import "@/components/features/admin/admin-shell.css"

const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const

function zoneKey(graph: CasaGraph, zoneParam: string): "all" | "salon" | "terrace" {
  const zones = graph.zones.filter((zone) => zone.data.status === "active")
  if (zoneParam === "salon" || zoneParam === "terrace" || zoneParam === "all") return zoneParam
  if (zoneParam === zones[0]?.id) return "salon"
  if (zoneParam === zones[1]?.id) return "terrace"
  return "all"
}

function zoneCapacity(graph: CasaGraph, zoneId: string) {
  const seats = graph.tables.filter((table) => table.data.zoneId === zoneId && table.data.active).reduce((sum, table) => sum + table.data.seatsMax, 0)
  return seats || Math.floor((graph.settings?.capacity.onlineCovers ?? 20) / Math.max(1, graph.zones.length))
}

function CasaDisponibilidadBoard({
  today,
  date,
  zone,
  initialGraph,
  initialItems,
}: {
  today: string
  date: string
  zone: string
  initialGraph?: CasaGraph | null
  initialItems?: CasaReservationItem[]
}) {
  const router = useRouter()
  const [graph, setGraph] = useState<CasaGraph | null>(initialGraph ?? null)
  const [items, setItems] = useState<CasaReservationItem[]>(initialItems ?? [])
  const [error, setError] = useState("")
  const [ready, setReady] = useState(Boolean(initialGraph))

  const refresh = useCallback(() => {
    Promise.all([loadCasaDesk("availability"), loadCasaDesk("reservations").catch(() => null)])
      .then(([operations, reservations]) => {
        setGraph(operations.operations?.graph ?? null)
        setItems(reservations?.items ?? [])
        setReady(true)
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : "No se pudo cargar.")
      })
  }, [])

  useEffect(() => {
    if (initialGraph) return
    refresh()
  }, [initialGraph, refresh])

  const chosen = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today
  const weekday = days[new Date(`${chosen}T12:00:00`).getDay()] ?? "mon"
  const day = graph?.settings?.week?.[weekday]
  const window = day && !day.closed ? (day.reservations[0] ?? day.service[0]) : null
  const zones = graph?.zones.filter((item) => item.data.status === "active") ?? []
  const closed = Boolean(day?.closed || (graph?.exceptions ?? []).some((item) => item.data.date === chosen && item.data.kind === "closed"))
  const quotaRows = graph ? casaQuotaRows(graph, items, chosen) : null
  const gridZone = graph ? zoneKey(graph, zone) : "all"

  return (
    <div className="mx-auto flex w-full max-w-[76rem] min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Heading as="h1" size="h3">Disponibilidad de reservas</Heading>
          <p className="text-sm text-olive-muted">
            Cada media hora: cuántas personas siguen libres y cuántas llegan. Una reserva confirmada ocupa a su grupo durante la duración. Las pendientes se ven en las que llegan y ocupan lugar al confirmar. Se actualiza sola mientras esta página está abierta.
          </p>
        </div>
        <Link href="/casa-admin/reservas" className="inline-flex h-11 items-center self-start text-sm font-semibold text-terracotta sm:shrink-0">
          Reservas
        </Link>
      </header>
      <form
        method="get"
        className="admin-card grid min-w-0 grid-cols-1 gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          const nextDate = String(form.get("date") ?? chosen)
          const nextZone = String(form.get("zone") ?? "all")
          router.push(`/casa-admin/reservas/disponibilidad?date=${nextDate}&zone=${nextZone}`)
        }}
      >
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-olive-muted">
          Fecha
          <input name="date" type="date" defaultValue={chosen} className="admin-control" />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-olive-muted">
          Zona
          <select name="zone" defaultValue={zone} className="admin-control">
            <option value="all">Todas las zonas</option>
            <option value="salon">{zones[0]?.data.name ?? "Zona 1"}</option>
            {zones[1] ? <option value="terrace">{zones[1].data.name}</option> : null}
          </select>
        </label>
        <Button type="submit" className="h-11 self-end rounded-xl">Ver</Button>
      </form>
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
      {!ready ? (
        <p className="admin-card p-4 text-sm text-olive-strong">Cargando cupos de Casa…</p>
      ) : !graph?.settings ? (
        <p className="admin-card p-4 text-sm text-olive-strong">La configuración del local no está conectada en este entorno.</p>
      ) : closed || !window ? (
        <p className="admin-card px-4 py-8 text-center text-sm text-olive-muted">
          {closed ? "Ese día está cerrado para reservas en línea." : "Falta el horario o la duración de una reserva para armar la grilla."}
        </p>
      ) : quotaRows === null || quotaRows.length === 0 ? (
        <p className="admin-card px-4 py-8 text-center text-sm text-olive-muted">Ese día no tiene franjas de reserva.</p>
      ) : (
        <section className="admin-card min-w-0 p-3 sm:p-4">
          <div className="mb-3 grid grid-cols-2 gap-2">
            <p className="rounded-2xl bg-cream px-3 py-2">
              <span className="block text-xs text-olive-muted">{zones[0]?.data.name ?? "Zona 1"}</span>
              <span className="font-heading text-xl font-extrabold text-olive">{zones[0] ? zoneCapacity(graph, zones[0].id) : 0}</span>
              <span className="block text-xs text-olive-muted">personas</span>
            </p>
            <p className="rounded-2xl bg-cream px-3 py-2">
              <span className="block text-xs text-olive-muted">{zones[1]?.data.name ?? "Zona 2"}</span>
              <span className="font-heading text-xl font-extrabold text-olive">{zones[1] ? zoneCapacity(graph, zones[1].id) : zones[0] ? zoneCapacity(graph, zones[0].id) : 0}</span>
              <span className="block text-xs text-olive-muted">personas</span>
            </p>
          </div>
          <CasaAvailabilityRefresh onTick={refresh} />
          <QuotaGrid rows={quotaRows} zone={gridZone} />
          <div className="mt-4">
            <QuotaLegend />
          </div>
        </section>
      )}
    </div>
  )
}

export { CasaDisponibilidadBoard }