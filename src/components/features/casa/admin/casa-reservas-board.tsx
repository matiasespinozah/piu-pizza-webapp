"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { AlertCircle, CalendarCheck, CalendarRange, Clock, Inbox, Search } from "lucide-react"
import { cn } from "cn"

import { ReservationListCard, SummaryTile } from "@/components/features/admin/reservations/reservation-admin-ui"
import { CasaManualReservationForm } from "@/components/features/casa/admin/casa-manual-reservation-form"
import { CasaReservationDetail } from "@/components/features/casa/admin/casa-reservation-detail"
import { CasaReservationFilters } from "@/components/features/casa/admin/casa-reservation-filters"
import { CasaReservationQuickActions } from "@/components/features/casa/admin/casa-reservation-quick-actions"
import { CasaReservationReception } from "@/components/features/casa/admin/casa-reservation-reception"
import { CasaReservationReceptionParity } from "@/components/features/casa/admin/casa-reservation-reception-parity"
import type { DayOverride } from "@/lib/reservations/day-policy"
import type { OperationRules } from "@/lib/reservations/operations"
import { CasaReservationScope } from "@/components/features/casa/admin/casa-reservation-scope"
import { loadCasaDesk, sendCasaDesk, type CasaGraph, type CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"
import { casaToListItem } from "@/lib/casa/admin/reservation-list"
import { pastWindow, staffView } from "@/lib/reservations/staff-views"
import { Heading } from "@/components/ui/typography"
import { casaHistoricalBackupHref, casaOperationalBackupHref } from "@/lib/reservations/backup-links"

type Query = {
  view?: string
  date?: string
  status?: string
  zone?: string
  q?: string
  month?: string
  id?: string
  serviceDate?: string
}

function hrefOf(params: Record<string, string | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value)
  }
  const text = search.toString()
  return text ? `/casa-admin/reservas?${text}` : "/casa-admin/reservas"
}

const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const

function dayClosed(graph: CasaGraph | null, iso: string) {
  if (!graph?.settings) return false
  const weekday = days[new Date(`${iso}T12:00:00`).getDay()] ?? "mon"
  const weekDay = graph.settings.week?.[weekday]
  if (weekDay?.closed) return true
  return (graph.exceptions ?? []).some((item) => item.data.date === iso && item.data.kind === "closed")
}

function CasaReservasBoard({
  today,
  query,
  initialItems = [],
  initialNextCursor = null,
  initialGraph = null,
  initialReady = false,
  initialPartyCap = null,
  initialReception = null,
  parityReservations = false,
  showHistoricalBackup = false,
}: {
  today: string
  query: Query
  initialItems?: CasaReservationItem[]
  initialNextCursor?: string | null
  initialGraph?: CasaGraph | null
  initialReady?: boolean
  initialPartyCap?: number | null
  initialReception?: { rules: OperationRules; day: DayOverride; confirmedCount: number; date: string } | null
  parityReservations?: boolean
  showHistoricalBackup?: boolean
}) {
  const [items, setItems] = useState<CasaReservationItem[]>(initialItems)
  const [graph, setGraph] = useState<CasaGraph | null>(initialGraph)
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [ready, setReady] = useState(initialReady)
  const [partyCap, setPartyCap] = useState<number | null>(initialPartyCap)

  const requested = query.view ? staffView(query.view) : undefined
  const filtersOnly = Boolean(query.date || query.status || query.zone || query.q)
  const view = requested ?? (filtersOnly ? undefined : "today")
  const past = pastWindow(view === "past" ? query.month : undefined, today)
  const scope = view === "today" || view === "future" || view === "past" ? view : null
  const anyFilter = Boolean(query.date || query.status || query.zone || query.q)
  const filters = { date: query.date, status: query.status, zone: query.zone, view, month: view === "past" ? past.month : undefined, q: query.q }
  const serviceDate = query.serviceDate && /^\d{4}-\d{2}-\d{2}$/.test(query.serviceDate) ? query.serviceDate : today
  const maxPartyPeople = partyCap ?? graph?.settings?.policies.maxParty ?? 8

  const reload = useCallback(async () => {
    const [reservations, floor] = await Promise.all([
      loadCasaDesk("reservations"),
      loadCasaDesk("floor", "", serviceDate).catch(() => null),
    ])
    setItems(reservations.items ?? [])
    setNextCursor(reservations.nextCursor ?? null)
    if (!parityReservations) setGraph(floor?.operations?.graph ?? null)
    const salonCap = floor?.floor?.rules?.maxParty?.salon
    if (typeof salonCap === "number") setPartyCap(salonCap)
    setReady(true)
  }, [parityReservations, serviceDate])

  useEffect(() => {
    if (initialReady) return
    let gone = false
    Promise.all([loadCasaDesk("reservations"), loadCasaDesk("floor", "", serviceDate).catch(() => null)])
      .then(([reservations, floor]) => {
        if (gone) return
        setItems(reservations.items ?? [])
        setNextCursor(reservations.nextCursor ?? null)
        setGraph(floor?.operations?.graph ?? null)
        const cap = floor?.floor?.rules?.maxParty?.salon
        if (typeof cap === "number") setPartyCap(cap)
        setReady(true)
      })
      .catch((caught: unknown) => {
        if (!gone) {
          setError(caught instanceof Error ? caught.message : "No se pudo cargar.")
          setReady(false)
        }
      })
    return () => {
      gone = true
    }
  }, [initialReady, serviceDate])

  async function act(payload: Record<string, unknown>) {
    setPending(true)
    setError("")
    try {
      await sendCasaDesk(payload)
      await reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  const visible = items.filter((item) => {
    if (query.q) {
      const haystack = `${item.name} ${item.publicCode}`.toLocaleLowerCase("es")
      if (!haystack.includes(query.q.toLocaleLowerCase("es"))) return false
    }
    if (query.date && item.date !== query.date) return false
    if (query.status && item.status !== query.status) return false
    if (view === "today") return item.date === today
    if (view === "future") return item.date > today
    if (view === "past") return item.date >= past.from && item.date <= past.to && item.date < today
    if (view === "attention") return item.status === "pending" || item.status === "reschedule_requested"
    if (view === "pending") return item.status === "pending"
    if (view === "upcoming") return item.status === "confirmed" && item.date >= today
    return true
  })

  const current = items.find((item) => item.id === query.id) ?? null
  const attention = items.filter((item) => item.status === "pending" || item.status === "reschedule_requested").length
  const pendingCount = items.filter((item) => item.status === "pending").length
  const confirmedToday = items.filter((item) => item.date === today && item.status === "confirmed").length
  const upcoming = items.filter((item) => item.status === "confirmed" && item.date >= today).length
  const zones: { id: string; name: string }[] = []
  const partial = Boolean(nextCursor && !anyFilter && !view)

  return (
    <div className="mx-auto flex w-full max-w-[76rem] min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <div className="flex flex-wrap gap-2">
            {casaOperationalBackupHref ? (
              <a
                href={casaOperationalBackupHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center rounded-lg border-2 border-status-done-solid bg-status-good-solid px-3 text-sm font-semibold text-cream shadow-tactile"
              >
                Respaldo
              </a>
            ) : null}
            {showHistoricalBackup && casaHistoricalBackupHref ? (
              <a
                href={casaHistoricalBackupHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center rounded-lg border-2 border-olive/30 bg-cream px-3 text-sm font-semibold text-olive shadow-tactile"
              >
                Histórico
              </a>
            ) : null}
          </div>
          <Heading as="h1" size="h3">
            Reservas
          </Heading>
          <p className="text-sm text-olive-muted">
            {parityReservations ? "Confirma, reagenda o anota una etiqueta opcional. Los cupos avisan, no te frenan." : "Confirma, reagenda o anota una mesa. Los cupos avisan, no te frenan."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link href="/casa-admin/reservas/historial" className="inline-flex h-11 items-center text-sm font-semibold text-olive">
            Todas las reservas
          </Link>
          <Link href="/casa-admin/reservas/disponibilidad" className="inline-flex h-11 items-center text-sm font-semibold text-terracotta lg:hidden">
            Cupos
          </Link>
          {ready ? <CasaManualReservationForm maxParty={maxPartyPeople} onCreated={reload} /> : null}
        </div>
      </header>

      {initialReception ? (
        <CasaReservationReceptionParity key={initialReception.date} {...initialReception} />
      ) : graph ? (
        <CasaReservationReception key={serviceDate} serviceDate={serviceDate} closedForDate={dayClosed(graph, serviceDate)} onChanged={reload} />
      ) : null}

      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}

      {!ready ? (
        <p className="admin-card flex items-start gap-3 p-4 text-sm text-olive-strong">
          <Inbox aria-hidden className="mt-0.5 size-5 shrink-0 text-olive-muted" />
          Cargando reservas de Casa…
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <SummaryTile href={hrefOf({ view: "attention" })} label="Requieren atención" value={attention} icon={AlertCircle} iconClass="bg-terracotta text-cream" active={view === "attention"} />
          <SummaryTile href={hrefOf({ view: "pending" })} label="Pendientes" value={pendingCount} icon={Clock} iconClass="bg-status-waiting-soft text-status-waiting" active={view === "pending"} />
          <SummaryTile href={hrefOf({ status: "confirmed", date: today })} label="Confirmadas hoy" value={confirmedToday} icon={CalendarCheck} iconClass="bg-status-good-soft text-status-good" active={!view && query.status === "confirmed" && query.date === today} />
          <SummaryTile href={hrefOf({ view: "upcoming" })} label="Próximas confirmadas" value={upcoming} icon={CalendarRange} iconClass="bg-olive text-cream" active={view === "upcoming"} />
        </ul>
      )}

      <CasaReservationScope active={scope} past={past} />

      <CasaReservationFilters
        q={query.q}
        date={query.date}
        status={query.status}
        zone={query.zone}
        view={query.view ? view : undefined}
        month={query.month}
        active={anyFilter}
        zones={zones}
        hideZones={parityReservations}
      />

      {ready ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
          {current ? (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f3f1e6] px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-8 lg:sticky lg:top-6 lg:z-auto lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto lg:bg-transparent lg:p-0">
              <CasaReservationDetail item={current} backHref={hrefOf(filters)} pending={pending} act={act} />
            </div>
          ) : (
            <div className="hidden flex-col items-center gap-3 rounded-3xl border border-dashed border-olive-line px-6 py-10 text-center lg:col-start-2 lg:row-start-1 lg:flex">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-olive-hover text-olive">
                <Inbox aria-hidden className="size-6" />
              </span>
              <p className="text-sm text-olive-muted">Elige una solicitud para ver el contacto, las acciones y el historial.</p>
            </div>
          )}

          <div className={cn("flex min-w-0 flex-col gap-2.5 lg:col-start-1 lg:row-start-1 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto", current && "max-lg:hidden")}>
            <p className="px-1 text-xs font-semibold text-olive-muted">
              {visible.length === 0 ? "Sin resultados" : partial ? `${visible.length} en esta página` : `${visible.length} ${visible.length === 1 ? "solicitud" : "solicitudes"}`}
            </p>
            <ul className="flex flex-col gap-2.5">
              {visible.length === 0 ? (
                <li className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-olive-line px-6 py-10 text-center">
                  <Search aria-hidden className="size-6 text-olive-soft" />
                  <p className="text-sm text-olive-muted">
                    {scope === "past" && past.empty
                      ? `Hoy es el primer día de ${past.label}. Lo de hoy está en Hoy.`
                      : scope === "past"
                        ? `No hay solicitudes en ${past.label}.`
                        : "No hay solicitudes con ese filtro."}
                  </p>
                </li>
              ) : null}
              {visible.map((item) => {
                const listItem = casaToListItem(item)
                const href = `${hrefOf({ ...filters, id: item.id })}#detalle`
                return (
                  <li key={item.id}>
                    <ReservationListCard
                      item={listItem}
                      href={href}
                      selected={item.id === query.id}
                      actions={<CasaReservationQuickActions item={listItem} onChanged={reload} />}
                    />
                  </li>
                )
              })}
            </ul>
            {nextCursor && !anyFilter && !view ? (
              <button
                type="button"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-olive-line text-sm font-semibold text-olive disabled:opacity-60"
                disabled={pending}
                onClick={() => {
                  setPending(true)
                  loadCasaDesk("reservations", nextCursor)
                    .then((body) => {
                      setItems((currentItems) => {
                        const seen = new Set(currentItems.map((row) => row.id))
                        return [...currentItems, ...(body.items ?? []).filter((row) => !seen.has(row.id))]
                      })
                      setNextCursor(body.nextCursor ?? null)
                    })
                    .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "No se pudo cargar."))
                    .finally(() => setPending(false))
                }}
              >
                Ver más
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export { CasaReservasBoard }
export type { Query }