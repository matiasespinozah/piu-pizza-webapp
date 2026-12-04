"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Heading } from "@/components/ui/typography"
import { loadCasaDesk, type CasaGraph, type CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"
import { quotaTone } from "@/lib/reservations/web-quota"
import { cn } from "cn"

const toneClass = {
  free: "bg-status-good-soft text-status-good",
  partial: "bg-status-waiting-soft text-status-waiting",
  high: "bg-status-waiting-soft text-status-waiting",
  none: "bg-status-closed-soft text-status-closed",
} as const

const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const

function CasaDisponibilidadBoard({ today, date, zone }: { today: string; date: string; zone: string }) {
  const router = useRouter()
  const [graph, setGraph] = useState<CasaGraph | null>(null)
  const [items, setItems] = useState<CasaReservationItem[]>([])
  const [error, setError] = useState("")
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let gone = false
    Promise.all([loadCasaDesk("availability"), loadCasaDesk("reservations").catch(() => null)])
      .then(([operations, reservations]) => {
        if (gone) return
        setGraph(operations.operations?.graph ?? null)
        setItems(reservations?.items ?? [])
        setReady(true)
      })
      .catch((caught: unknown) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "No se pudo cargar.")
      })
    return () => {
      gone = true
    }
  }, [])

  const chosen = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today
  const weekday = days[new Date(`${chosen}T12:00:00`).getDay()] ?? "mon"
  const day = graph?.settings?.week?.[weekday]
  const window = day && !day.closed ? (day.reservations[0] ?? day.service[0]) : null
  const zones = graph?.zones ?? []
  const shown = zone === "all" ? zones : zones.filter((item) => item.id === zone)
  const rows = window ? halfHours(window.opensAt, window.closesAt) : []
  const closed = Boolean(day?.closed || (graph?.exceptions ?? []).some((item) => item.data.date === chosen && item.data.kind === "closed"))

  return (
    <div className="mx-auto flex w-full max-w-[76rem] min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Heading as="h1" size="h3">Disponibilidad de reservas</Heading>
          <p className="text-sm text-olive-muted">
            Cada media hora: cuántas personas siguen libres y cuántas llegan. Una reserva confirmada ocupa a su grupo durante la duración. Las pendientes se ven en las que llegan y ocupan lugar al confirmar.
          </p>
        </div>
        <Link href="/casa-admin/reservas" className="inline-flex h-11 items-center self-start text-sm font-semibold text-terracotta sm:shrink-0">
          Reservas
        </Link>
      </header>
      <form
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
            {zones.map((item) => <option key={item.id} value={item.id}>{item.data.name}</option>)}
          </select>
        </label>
        <Button type="submit" className="h-11 self-end rounded-xl">Ver</Button>
      </form>
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
      {!ready ? null : !graph?.settings ? (
        <p className="admin-card p-4 text-sm text-olive-strong">La configuración del local no está conectada en este entorno.</p>
      ) : closed || !window ? (
        <p className="admin-card px-4 py-8 text-center text-sm text-olive-muted">
          {closed ? "Ese día está cerrado para reservas en línea." : "Falta el horario o la duración de una reserva para armar la grilla."}
        </p>
      ) : rows.length === 0 ? (
        <p className="admin-card px-4 py-8 text-center text-sm text-olive-muted">Ese día no tiene franjas de reserva.</p>
      ) : (
        <section className="admin-card min-w-0 p-3 sm:p-4">
          <div className={cn("mb-3 grid gap-2", shown.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
            {shown.map((item) => (
              <p key={item.id} className="rounded-2xl bg-cream px-3 py-2">
                <span className="block text-xs text-olive-muted">{item.data.name}</span>
                <span className="font-heading text-xl font-extrabold text-olive">{seatsOf(graph, item.id)}</span>
                <span className="block text-xs text-olive-muted">personas</span>
              </p>
            ))}
          </div>
          <div className={cn("grid gap-5", shown.length > 1 && "lg:grid-cols-2")}>
            {shown.map((item) => (
              <section key={item.id}>
                <h2 className="mb-2 font-heading text-lg font-extrabold text-olive">{item.data.name}</h2>
                <ul className="flex flex-col gap-2">
                  {rows.map((time) => {
                    const cell = cellOf(items, chosen, time, item.id, seatsOf(graph, item.id))
                    return (
                      <li key={time} className={cn("flex min-h-11 items-center rounded-2xl px-3 py-2 text-sm font-semibold", toneClass[quotaTone(cell)])}>
                        {line(time, item.data.name, cell)}
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-olive-strong">
            <li className="inline-flex min-h-11 items-center gap-1.5"><span className="size-2.5 rounded-full bg-status-good-solid" /> Hay lugar</li>
            <li className="inline-flex min-h-11 items-center gap-1.5"><span className="size-2.5 rounded-full bg-status-waiting-solid" /> Menos de 5 personas</li>
            <li className="inline-flex min-h-11 items-center gap-1.5"><span className="size-2.5 rounded-full bg-status-closed" /> Sin lugar</li>
          </ul>
        </section>
      )}
    </div>
  )
}

function seatsOf(graph: CasaGraph, zoneId: string) {
  const seats = graph.tables.filter((table) => table.data.zoneId === zoneId && table.data.active).reduce((sum, table) => sum + table.data.seatsMax, 0)
  return seats || graph.settings?.capacity.onlineCovers || 0
}

function cellOf(items: CasaReservationItem[], date: string, time: string, zoneId: string, web: number) {
  const used = items
    .filter((item) => item.date === date && item.time === time && item.zoneId === zoneId && (item.status === "confirmed" || item.status === "arrived"))
    .reduce((sum, item) => sum + item.partySize, 0)
  return { used, web }
}

function line(time: string, label: string, cell: { used: number; web: number }) {
  const who = cell.used === 1 ? "llega 1 persona" : `llegan ${cell.used} personas`
  if (cell.web <= 0) return `${time} — ${label}: sin lugar · ${who}`
  return `${time} — ${label}: quedan ${Math.max(0, cell.web - cell.used)} de ${cell.web} personas · ${who}`
}

function halfHours(opensAt: string, closesAt: string) {
  const rows: string[] = []
  let cursor = minutes(opensAt)
  const end = minutes(closesAt)
  while (cursor < end && rows.length < 48) {
    rows.push(clock(cursor))
    cursor += 30
  }
  return rows
}

function minutes(value: string) {
  const [hour, minute] = value.split(":").map(Number)
  return hour * 60 + minute
}

function clock(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`
}

export { CasaDisponibilidadBoard }
