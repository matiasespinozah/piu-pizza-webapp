"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertCircle, ArrowLeft, CalendarCheck, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Clock, Contact, Inbox, MapPin, MessageSquareText, Phone, Plus, Search, Users, Zap } from "lucide-react"
import { cn } from "cn"

import { DetailFact, DetailSection, SummaryTile, shortDate } from "@/components/features/admin/reservations/reservation-admin-ui"
import { ReservationStatusBadge } from "@/components/features/reservations/reservation-status-badge"
import { Button } from "@/components/ui/button"
import { Heading } from "@/components/ui/typography"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { loadCasaDesk, sendCasaDesk, type CasaGraph, type CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"
import { pastWindow, staffView } from "@/lib/reservations/staff-views"
import { formatVisitDate } from "@/lib/reservations/schedule"
import type { ReservationStatus } from "@/lib/reservations/types"
import { statusLabel } from "@/lib/reservations/views"
import { statusTone, type StatusTone } from "@/lib/reservations/status-tone"

const toneBar: Record<StatusTone, string> = {
  waiting: "bg-status-waiting-solid",
  good: "bg-status-good-solid",
  done: "bg-status-done-solid",
  rejected: "bg-status-closed",
  neutral: "bg-olive-soft",
}

const knownStatus: ReservationStatus[] = ["pending", "confirmed", "rejected", "reschedule_requested", "cancelled", "arrived", "completed"]

type Query = {
  view?: string
  date?: string
  status?: string
  zone?: string
  q?: string
  month?: string
  id?: string
}

function asStatus(value: string): ReservationStatus {
  return knownStatus.includes(value as ReservationStatus) ? (value as ReservationStatus) : "pending"
}

function hrefOf(params: Record<string, string | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value)
  }
  const text = search.toString()
  return text ? `/casa-admin/reservas?${text}` : "/casa-admin/reservas"
}

function CasaReservasBoard({ today, query }: { today: string; query: Query }) {
  const router = useRouter()
  const [items, setItems] = useState<CasaReservationItem[]>([])
  const [graph, setGraph] = useState<CasaGraph | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const requested = query.view ? staffView(query.view) : undefined
  const filtersOnly = Boolean(query.date || query.status || query.zone || query.q)
  const view = requested ?? (filtersOnly ? undefined : "today")
  const past = pastWindow(view === "past" ? query.month : undefined, today)
  const scope = view === "today" || view === "future" || view === "past" ? view : null
  const anyFilter = Boolean(query.date || query.status || query.zone || query.q)
  const filters = { date: query.date, status: query.status, zone: query.zone, view, month: view === "past" ? past.month : undefined, q: query.q }

  useEffect(() => {
    let gone = false
    Promise.all([loadCasaDesk("reservations"), loadCasaDesk("floor").catch(() => null)])
      .then(([reservations, floor]) => {
        if (gone) return
        setItems(reservations.items ?? [])
        setNextCursor(reservations.nextCursor ?? null)
        setGraph(floor?.operations?.graph ?? null)
      })
      .catch((caught: unknown) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "No se pudo cargar.")
      })
    return () => {
      gone = true
    }
  }, [])

  async function act(payload: Record<string, unknown>) {
    setPending(true)
    setError("")
    try {
      await sendCasaDesk(payload)
      const body = await loadCasaDesk("reservations")
      setItems(body.items ?? [])
      setNextCursor(body.nextCursor ?? null)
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
    if (query.zone && item.zoneId !== query.zone) return false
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

  return (
    <div className="mx-auto flex w-full max-w-[76rem] min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <Heading as="h1" size="h3">Reservas</Heading>
          <p className="text-sm text-olive-muted">Confirma, reagenda o anota una mesa. Los cupos avisan, no te frenan.</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link href="/casa-admin/reservas/disponibilidad" className="inline-flex h-11 items-center text-sm font-semibold text-terracotta lg:hidden">
            Cupos
          </Link>
          <ManualSheet pending={pending} zones={graph?.zones ?? []} act={act} />
        </div>
      </header>
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <SummaryTile href={hrefOf({ view: "attention" })} label="Requieren atención" value={attention} icon={AlertCircle} iconClass="bg-terracotta text-cream" active={view === "attention"} />
        <SummaryTile href={hrefOf({ view: "pending" })} label="Pendientes" value={pendingCount} icon={Clock} iconClass="bg-status-waiting-soft text-status-waiting" active={view === "pending"} />
        <SummaryTile href={hrefOf({ status: "confirmed", date: today })} label="Confirmadas hoy" value={confirmedToday} icon={CalendarCheck} iconClass="bg-status-good-soft text-status-good" active={!view && query.status === "confirmed" && query.date === today} />
        <SummaryTile href={hrefOf({ view: "upcoming" })} label="Próximas confirmadas" value={upcoming} icon={CalendarRange} iconClass="bg-olive text-cream" active={view === "upcoming"} />
      </ul>
      <ScopeTabs active={scope} past={past} />
      <div className="min-w-0">
        <Button type="button" className="h-11 rounded-xl" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((current) => !current)}>
          Filtrar
          {anyFilter ? <span aria-hidden className="size-2 rounded-full bg-cream" /> : null}
        </Button>
        {filtersOpen ? (
          <form
            className="flex min-w-0 flex-col gap-3 pt-3 lg:flex-row lg:flex-wrap lg:items-end"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              const next = String(form.get("q") ?? "") || undefined
              router.push(hrefOf({ ...filters, q: next, date: String(form.get("date") ?? "") || undefined, status: String(form.get("status") ?? "") || undefined, zone: String(form.get("zone") ?? "") || undefined, id: undefined }))
            }}
          >
            <label className="relative flex min-w-0 flex-col gap-1 text-sm font-semibold text-olive lg:w-56">
              Nombre o referencia
              <span className="relative">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-olive-muted" />
                <input name="q" defaultValue={query.q} placeholder="Nombre o referencia" className="admin-control w-full pl-9" />
              </span>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold text-olive lg:w-40">
              Fecha
              <input name="date" type="date" defaultValue={query.date} className="admin-control w-full" />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold text-olive lg:w-44">
              Estado
              <select name="status" defaultValue={query.status ?? ""} className="admin-control w-full">
                <option value="">Todos</option>
                {knownStatus.map((status) => <option key={status} value={status}>{statusLabel[status]}</option>)}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold text-olive lg:w-36">
              Zona
              <select name="zone" defaultValue={query.zone ?? ""} className="admin-control w-full">
                <option value="">Todas</option>
                {(graph?.zones ?? []).map((zone) => <option key={zone.id} value={zone.id}>{zone.data.name}</option>)}
              </select>
            </label>
            <Button type="submit" className="h-11 rounded-xl">Aplicar</Button>
            {anyFilter ? <Link href={hrefOf({ view })} className="inline-flex h-11 items-center text-sm font-semibold text-olive">Limpiar</Link> : null}
          </form>
        ) : null}
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
        {current ? (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f3f1e6] px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-8 lg:sticky lg:top-6 lg:z-auto lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto lg:bg-transparent lg:p-0">
            <CasaDetail item={current} backHref={hrefOf(filters)} pending={pending} zones={graph?.zones ?? []} tables={graph?.tables ?? []} act={act} />
          </div>
        ) : (
          <div className="hidden flex-col items-center gap-3 rounded-3xl border border-dashed border-olive-line px-6 py-10 text-center lg:col-start-2 lg:row-start-1 lg:flex">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-olive-hover text-olive"><Inbox aria-hidden className="size-6" /></span>
            <p className="text-sm text-olive-muted">Elige una solicitud para ver el contacto, las acciones y el historial.</p>
          </div>
        )}
        <div className={cn("flex min-w-0 flex-col gap-2.5 lg:col-start-1 lg:row-start-1 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto", current && "max-lg:hidden")}>
          <p className="px-1 text-xs font-semibold text-olive-muted">
            {visible.length === 0 ? "Sin resultados" : `${visible.length} ${visible.length === 1 ? "solicitud" : "solicitudes"}`}
          </p>
          <ul className="flex flex-col gap-2.5">
            {visible.length === 0 ? (
              <li className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-olive-line px-6 py-10 text-center">
                <Search aria-hidden className="size-6 text-olive-soft" />
                <p className="text-sm text-olive-muted">{scope === "past" && past.empty ? `Hoy es el primer día de ${past.label}. Lo de hoy está en Hoy.` : scope === "past" ? `No hay solicitudes en ${past.label}.` : "No hay solicitudes con ese filtro."}</p>
              </li>
            ) : null}
            {visible.map((item) => {
              const status = asStatus(item.status)
              const tone = statusTone[status]
              const selected = item.id === query.id
              return (
                <li key={item.id}>
                  <article className={cn("admin-card relative overflow-hidden", selected && "ring-2 ring-olive")}>
                    <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", toneBar[tone])} />
                    <Link href={`${hrefOf({ ...filters, id: item.id })}#detalle`} aria-current={selected ? "true" : undefined} className="flex items-stretch gap-3 p-3 pl-4">
                      <span className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-cream py-2 text-center">
                        <span className="font-heading text-lg leading-none font-extrabold text-olive">{item.time}</span>
                        <span className="mt-1 text-[0.6875rem] leading-tight text-olive-muted capitalize">{shortDate(item.date)}</span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="min-w-0 font-heading text-base leading-tight font-bold text-olive">{item.name}</span>
                          <ReservationStatusBadge status={status} label={statusLabel[status]} />
                        </span>
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-olive-strong">
                          <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3.5 text-olive-muted" />{item.partySize}</span>
                          <span className="inline-flex items-center gap-1"><MapPin aria-hidden className="size-3.5 text-olive-muted" />{item.zoneName || "Sin zona"}</span>
                          <span className="font-label text-xs text-olive-muted">{item.publicCode}</span>
                        </span>
                      </span>
                    </Link>
                  </article>
                </li>
              )
            })}
          </ul>
          {nextCursor ? (
            <Button
              type="button"
              variant="secondary"
              className="h-11"
              disabled={pending}
              onClick={() => {
                setPending(true)
                loadCasaDesk("reservations", nextCursor)
                  .then((body) => {
                    setItems((currentItems) => {
                      const seen = new Set(currentItems.map((item) => item.id))
                      return [...currentItems, ...(body.items ?? []).filter((item) => !seen.has(item.id))]
                    })
                    setNextCursor(body.nextCursor ?? null)
                  })
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "No se pudo cargar."))
                  .finally(() => setPending(false))
              }}
            >
              Ver más
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function ScopeTabs({ active, past }: { active: "today" | "future" | "past" | null; past: ReturnType<typeof pastWindow> }) {
  const scopes = [
    { view: "today", label: "Hoy" },
    { view: "future", label: "Futuras" },
    { view: "past", label: "Pasadas" },
  ] as const
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Cuándo">
        {scopes.map((item) => {
          const on = active === item.view
          const href = item.view === "past" ? `/casa-admin/reservas?view=past&month=${past.month}` : `/casa-admin/reservas?view=${item.view}`
          return (
            <Link key={item.view} href={href} role="tab" aria-selected={on} className={cn("inline-flex h-11 items-center justify-center rounded-xl text-sm font-semibold", on ? "bg-primary text-primary-foreground" : "border border-olive-line text-olive")}>
              {item.label}
            </Link>
          )
        })}
      </div>
      {active === "past" ? (
        <div className="flex items-center justify-between gap-2">
          <Link href={`/casa-admin/reservas?view=past&month=${past.previousMonth}`} aria-label="Mes anterior" className="inline-flex size-11 items-center justify-center rounded-xl border border-olive-line text-olive"><ChevronLeft aria-hidden className="size-5" /></Link>
          <p className="min-w-0 truncate text-center text-sm font-semibold text-olive">{past.label}</p>
          {past.nextMonth ? (
            <Link href={`/casa-admin/reservas?view=past&month=${past.nextMonth}`} aria-label="Mes siguiente" className="inline-flex size-11 items-center justify-center rounded-xl border border-olive-line text-olive"><ChevronRight aria-hidden className="size-5" /></Link>
          ) : (
            <span aria-hidden className="inline-flex size-11 items-center justify-center rounded-xl border border-olive-line text-olive-soft"><ChevronRight className="size-5" /></span>
          )}
        </div>
      ) : null}
    </div>
  )
}

function CasaDetail({
  item,
  backHref,
  pending,
  zones,
  tables,
  act,
}: {
  item: CasaReservationItem
  backHref: string
  pending: boolean
  zones: CasaGraph["zones"]
  tables: CasaGraph["tables"]
  act: (payload: Record<string, unknown>) => Promise<void>
}) {
  const status = asStatus(item.status)
  const [notes, setNotes] = useState(item.notes)
  const [date, setDate] = useState(item.proposedDate || item.date)
  const [time, setTime] = useState(item.proposedTime || item.time)
  const [zoneId, setZoneId] = useState(item.zoneId || zones[0]?.id || "")
  const [tableId, setTableId] = useState(item.tableIds[0] ?? "")
  return (
    <article id="detalle" className="admin-card scroll-mt-4 overflow-hidden">
      <header className="flex flex-col gap-3 px-4 py-4 sm:px-5">
        <Link href={backHref} className="inline-flex h-11 items-center gap-1 self-start text-sm font-semibold text-olive lg:hidden">
          <ArrowLeft aria-hidden className="size-4" />
          Volver a la lista
        </Link>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-heading text-2xl leading-tight font-extrabold break-words text-olive">{item.name}</h2>
            <p className="mt-0.5 font-label text-xs tracking-[0.14em] text-olive-muted">{item.publicCode}</p>
          </div>
          <ReservationStatusBadge status={status} label={statusLabel[status]} size="md" />
        </div>
      </header>
      <DetailSection icon={CalendarDays} title="Visita">
        <dl className="grid grid-cols-2 gap-2">
          <DetailFact label="Fecha" value={formatVisitDate(item.date)} wide />
          <DetailFact label="Hora" value={item.time} />
          <DetailFact label="Personas" value={String(item.partySize)} />
          <DetailFact label="Zona" value={item.zoneName || "Sin zona"} wide />
        </dl>
      </DetailSection>
      <DetailSection icon={Contact} title="Contacto">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-cream p-2 pl-3">
          <p className="min-w-0 truncate font-heading text-base font-bold text-olive">{item.phone || "Sin teléfono"}</p>
          {item.phone ? (
            <Button asChild className="h-11 shrink-0 rounded-xl bg-status-done-solid hover:bg-status-done-solid/90">
              <a href={`tel:${item.phone.replaceAll(" ", "")}`}><Phone aria-hidden />Llamar</a>
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-olive-muted">Abre el teléfono. No avisa al cliente.</p>
      </DetailSection>
      <DetailSection icon={MessageSquareText} title="Observaciones">
        {item.notes ? <p className="rounded-xl border-l-2 border-terracotta bg-cream px-3 py-2.5 text-sm whitespace-pre-line text-olive-strong">{item.notes}</p> : <p className="text-sm text-olive-muted">Sin observaciones.</p>}
        {item.proposedDate ? <p className="text-sm text-olive">Propuesta: {item.proposedDate} {item.proposedTime}</p> : null}
      </DetailSection>
      <DetailSection icon={MessageSquareText} title="Nota interna">
        <Input aria-label="Nota" value={notes} onChange={(event) => setNotes(event.target.value)} className="admin-control" />
        <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "note", id: item.id, notes })}>Guardar nota</Button>
      </DetailSection>
      <DetailSection icon={Zap} title="Acciones">
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="h-11" disabled={pending} onClick={() => void act({ action: "confirm", id: item.id })}>Confirmar</Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "reject", id: item.id })}>Rechazar</Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "cancel", id: item.id })}>Cancelar</Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "arrive", id: item.id })}>Llegó</Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "complete", id: item.id })}>Finalizar</Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input aria-label="Nueva fecha" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="admin-control" />
          <Input aria-label="Nueva hora" value={time} onChange={(event) => setTime(event.target.value)} className="admin-control" />
          <select aria-label="Zona del cambio" value={zoneId} onChange={(event) => setZoneId(event.target.value)} className="admin-control">
            {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.data.name}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "propose", id: item.id, proposedDate: date, proposedTime: time, proposedZoneId: zoneId })}>Proponer horario</Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "reschedule", id: item.id, request: { date, time, partySize: item.partySize, zoneId, customerName: item.name, customerPhone: item.phone, customerEmail: "", notes: item.notes } })}>Reagendar</Button>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select aria-label="Mesa" value={tableId} onChange={(event) => setTableId(event.target.value)} className="admin-control">
            <option value="">Sin mesa</option>
            {tables.map((table) => <option key={table.id} value={table.id}>{table.data.label}</option>)}
          </select>
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !tableId} onClick={() => void act({ action: "assign", id: item.id, tableIds: [tableId] })}>Asignar mesa</Button>
        </div>
      </DetailSection>
    </article>
  )
}

function ManualSheet({ pending, zones, act }: { pending: boolean; zones: CasaGraph["zones"]; act: (payload: Record<string, unknown>) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    await act({
      action: "create",
      request: {
        date: String(form.get("date") ?? ""),
        time: String(form.get("time") ?? ""),
        partySize: Number(form.get("partySize") ?? 2),
        zoneId: String(form.get("zoneId") ?? ""),
        customerName: String(form.get("customerName") ?? ""),
        customerPhone: String(form.get("customerPhone") ?? ""),
        customerEmail: "",
        notes: String(form.get("notes") ?? ""),
      },
    })
    setOpen(false)
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" className="h-11 shrink-0"><Plus aria-hidden />Nueva reserva</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetTitle>Nueva reserva</SheetTitle>
        <SheetDescription>Queda en Casa. No se publica en Restaurant.</SheetDescription>
        <form className="mt-4 grid gap-3" onSubmit={onSubmit}>
          <Input name="date" aria-label="Fecha" type="date" required className="admin-control" />
          <Input name="time" aria-label="Hora" defaultValue="19:00" required className="admin-control" />
          <Input name="partySize" aria-label="Personas" inputMode="numeric" defaultValue="2" required className="admin-control" />
          <select name="zoneId" aria-label="Zona" className="admin-control" defaultValue={zones[0]?.id ?? ""}>
            {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.data.name}</option>)}
          </select>
          <Input name="customerName" aria-label="Nombre" required className="admin-control" />
          <Input name="customerPhone" aria-label="Teléfono" required className="admin-control" />
          <Input name="notes" aria-label="Nota" className="admin-control" />
          <Button type="submit" className="h-11" disabled={pending}>Guardar solicitud</Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}

export { CasaReservasBoard }
export type { Query }
