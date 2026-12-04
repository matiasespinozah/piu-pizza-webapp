"use client"

import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

type Item = {
  id: string
  publicCode: string
  date: string
  time: string
  partySize: number
  zoneId: string
  zoneName: string
  status: string
  name: string
  phone: string
  notes: string
  tableIds: string[]
  proposedDate: string
  proposedTime: string
}

type Graph = {
  zones: { id: string; data: { name: string; status: string } }[]
  tables: { id: string; data: { label: string; zoneId: string; seatsMax: number; active: boolean } }[]
  combinations: { id: string; data: { label: string; tableIds: string[] } }[]
  blocks: { id: string; data: { date: string; reason: string; scope: string } }[]
  exceptions: { id: string; data: { date: string; kind: string; note: string } }[]
  settings: { policies: { durationMinutes: number | null; minLeadMinutes: number | null; maxLeadDays: number | null; minParty: number | null; maxParty: number | null }; capacity: { operationalCovers: number | null; onlineCovers: number | null; walkInCovers: number | null } } | null
}

const statusLabel: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  rejected: "Rechazada",
  cancelled: "Cancelada",
  arrived: "En el local",
  completed: "Cerrada",
  reschedule_requested: "Propuesta enviada",
}

async function load(view: string, cursor = "") {
  const suffix = cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
  const response = await fetch(`/admin/casa/desk?view=${view}${suffix}`, { headers: { [casaRequestHeader]: casaRequestValue } })
  const body = (await response.json()) as { ok?: boolean; items?: Item[]; nextCursor?: string | null; operations?: { graph: Graph } }
  if (!response.ok || !body.ok) throw new Error(response.status === 403 ? "No tienes permiso para esta consulta." : "No se pudo cargar.")
  return body
}

async function send(payload: Record<string, unknown>) {
  const response = await fetch("/admin/casa/desk", {
    method: "POST",
    headers: { "content-type": "application/json", [casaRequestHeader]: casaRequestValue },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    if (response.status === 403) throw new Error("No tienes permiso para esta acción.")
    if (response.status === 409) throw new Error("El dato cambió. Vuelve a intentar.")
    throw new Error("La operación no se pudo guardar.")
  }
}

function CasaOps({ mode, today }: { mode: "home" | "reservas" | "atencion" | "mesas" | "disponibilidad" | "configuracion"; today: string }) {
  const view = mode === "home" ? "home" : mode === "reservas" ? "reservations" : mode === "atencion" ? "service" : mode === "mesas" ? "floor" : mode === "disponibilidad" ? "availability" : "settings"
  const [items, setItems] = useState<Item[]>([])
  const [graph, setGraph] = useState<Graph | null>(null)
  const [filter, setFilter] = useState("hoy")
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)

  async function refresh() {
    const body = await load(view)
    setItems(body.items ?? [])
    setGraph(body.operations?.graph ?? null)
    setNextCursor(body.nextCursor ?? null)
  }

  useEffect(() => {
    let gone = false
    load(view)
      .then((body) => {
        if (gone) return
        setItems(body.items ?? [])
        setGraph(body.operations?.graph ?? null)
        setNextCursor(body.nextCursor ?? null)
      })
      .catch((caught: unknown) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "No se pudo cargar.")
      })
    return () => {
      gone = true
    }
  }, [view])

  async function act(payload: Record<string, unknown>) {
    setPending(true)
    setError("")
    try {
      await send(payload)
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  const visible = items.filter((item) => {
    if (mode === "atencion") return item.date === today && (item.status === "confirmed" || item.status === "arrived")
    if (filter === "hoy") return item.date === today
    if (filter === "pendientes") return item.status === "pending" || item.status === "reschedule_requested"
    if (filter === "proximas") return item.date >= today && item.status !== "cancelled" && item.status !== "rejected"
    return true
  })
  const current = items.find((item) => item.id === selected) ?? null
  const pendingCount = items.filter((item) => item.status === "pending").length
  const todayCount = items.filter((item) => item.date === today && item.status === "confirmed").length

  return (
    <div className="mx-auto flex w-full max-w-[76rem] flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-[1.7rem] leading-none font-extrabold tracking-tight text-olive">
          {mode === "home" ? "Dashboard" : mode === "reservas" ? "Reservas" : mode === "atencion" ? "Atención" : mode === "mesas" ? "Mesas" : mode === "disponibilidad" ? "Disponibilidad de reservas" : "Configuración"}
        </h1>
        <p className="text-sm text-olive-muted">
          {mode === "reservas"
            ? "Confirma, reagenda o anota una mesa. Los cupos avisan, no te frenan."
            : mode === "disponibilidad"
              ? "Bloqueos y cierres del día. Las reservas confirmadas siguen en Reservas."
              : mode === "configuracion"
                ? "Horario, cupos y plano de Casa PIÙ."
                : mode === "atencion"
                  ? "Llegadas y mesas de hoy."
                  : "Resumen de la operación de hoy"}
        </p>
      </header>
      {error ? <p className="text-sm font-semibold text-terracotta">{error}</p> : null}
      {mode === "reservas" || mode === "home" ? (
        <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
          <li className="admin-card flex min-h-24 flex-col justify-between px-3.5 py-3">
            <p className="text-sm font-semibold text-olive-strong">Confirmadas de hoy</p>
            <p className="font-heading text-3xl font-extrabold text-olive">{todayCount}</p>
          </li>
          <li className="admin-card flex min-h-24 flex-col justify-between px-3.5 py-3">
            <p className="text-sm font-semibold text-olive-strong">Pendientes</p>
            <p className="font-heading text-3xl font-extrabold text-olive">{pendingCount}</p>
          </li>
        </ul>
      ) : null}
      {mode === "reservas" || mode === "atencion" || mode === "home" ? (
        <>
          {mode === "reservas" ? (
            <div className="flex gap-2 overflow-x-auto">
              {[
                ["hoy", "Hoy"],
                ["pendientes", "Pendientes"],
                ["proximas", "Próximas"],
                ["todas", "Todas"],
              ].map(([id, label]) => (
                <Button key={id} type="button" variant={filter === id ? "primary" : "secondary"} className="min-h-11" onClick={() => setFilter(id)}>
                  {label}
                </Button>
              ))}
            </div>
          ) : null}
          <ul className="flex flex-col gap-2">
            {visible.length === 0 ? <li className="admin-card p-4 text-sm text-olive-muted">Todavía no hay reservas en esta vista.</li> : null}
            {visible.map((item) => (
              <li key={item.id}>
                <button type="button" className="admin-card flex min-h-11 w-full flex-col items-start gap-1 p-3.5 text-left" onClick={() => setSelected(item.id)}>
                  <span className="font-semibold text-olive">{item.publicCode || "Sin código"} · {item.name}</span>
                  <span className="text-sm text-olive-muted">{item.date} {item.time} · {item.partySize} personas · {statusLabel[item.status] ?? item.status}</span>
                </button>
              </li>
            ))}
          </ul>
          {mode === "reservas" && nextCursor ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              disabled={pending}
              onClick={() => {
                setPending(true)
                load(view, nextCursor)
                  .then((body) => {
                    setItems((current) => {
                      const seen = new Set(current.map((item) => item.id))
                      return [...current, ...(body.items ?? []).filter((item) => !seen.has(item.id))]
                    })
                    setNextCursor(body.nextCursor ?? null)
                  })
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "No se pudo cargar."))
                  .finally(() => setPending(false))
              }}
            >
              Ver más reservas
            </Button>
          ) : null}
          {current && mode !== "home" ? (
            <section className="admin-card flex flex-col gap-3 p-4">
              <h2 className="font-heading text-xl font-extrabold text-olive">{current.name}</h2>
              <p className="text-sm text-olive-muted">{current.phone} · {current.zoneName} · mesas {current.tableIds.join(", ") || "sin asignar"}</p>
              {current.notes ? <p className="text-sm text-olive">{current.notes}</p> : null}
              {current.proposedDate ? <p className="text-sm text-olive">Propuesta: {current.proposedDate} {current.proposedTime}</p> : null}
              <div className="flex flex-wrap gap-2">
                {mode === "reservas" ? (
                  <>
                    <Button type="button" className="min-h-11" disabled={pending} onClick={() => act({ action: "confirm", id: current.id })}>Confirmar</Button>
                    <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => act({ action: "reject", id: current.id })}>Rechazar</Button>
                    <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => act({ action: "cancel", id: current.id })}>Cancelar</Button>
                  </>
                ) : (
                  <>
                    <Button type="button" className="min-h-11" disabled={pending} onClick={() => act({ action: "arrive", id: current.id })}>Llegó</Button>
                    <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => act({ action: "complete", id: current.id })}>Cerrar</Button>
                  </>
                )}
              </div>
              {mode === "reservas" ? <ManualActions current={current} pending={pending} act={act} zones={graph?.zones ?? []} /> : <AssignBox current={current} pending={pending} act={act} />}
            </section>
          ) : null}
          {mode === "reservas" ? <ManualCreate pending={pending} act={act} /> : null}
        </>
      ) : null}
      {mode === "mesas" ? <FloorForm graph={graph} pending={pending} act={act} /> : null}
      {mode === "disponibilidad" ? <AvailabilityForm graph={graph} pending={pending} act={act} /> : null}
      {mode === "configuracion" ? (
        <>
          <SettingsForm graph={graph} pending={pending} act={act} />
          <FloorForm graph={graph} pending={pending} act={act} />
        </>
      ) : null}
    </div>
  )
}

function ManualCreate({ pending, act }: { pending: boolean; act: (payload: Record<string, unknown>) => Promise<void> }) {
  const [date, setDate] = useState("")
  const [time, setTime] = useState("19:00")
  const [partySize, setPartySize] = useState("2")
  const [zoneId, setZoneId] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  return (
    <form
      className="admin-card grid gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        void act({
          action: "create",
          request: { date, time, partySize: Number(partySize), zoneId, customerName, customerPhone, customerEmail: "", notes: "" },
        })
      }}
    >
      <h2 className="font-heading text-lg font-extrabold text-olive">Reserva manual</h2>
      <Input aria-label="Fecha" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Hora" value={time} onChange={(event) => setTime(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Personas" inputMode="numeric" value={partySize} onChange={(event) => setPartySize(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Zona" value={zoneId} onChange={(event) => setZoneId(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Nombre" value={customerName} onChange={(event) => setCustomerName(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Teléfono" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} className="min-h-11 bg-cream" />
      <Button type="submit" className="min-h-11" disabled={pending}>Guardar solicitud</Button>
    </form>
  )
}

function ManualActions({
  current,
  pending,
  act,
  zones,
}: {
  current: Item
  pending: boolean
  act: (payload: Record<string, unknown>) => Promise<void>
  zones: { id: string; data: { name: string } }[]
}) {
  const [notes, setNotes] = useState(current.notes)
  const [date, setDate] = useState(current.date)
  const [time, setTime] = useState(current.time)
  const [zoneId, setZoneId] = useState(current.zoneId || zones[0]?.id || "")
  return (
    <div className="grid gap-3">
      <Input aria-label="Nota" value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-11 bg-cream" />
      <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => act({ action: "note", id: current.id, notes })}>Guardar nota</Button>
      <div className="grid gap-2 sm:grid-cols-3">
        <Input aria-label="Nueva fecha" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="min-h-11 bg-cream" />
        <Input aria-label="Nueva hora" value={time} onChange={(event) => setTime(event.target.value)} className="min-h-11 bg-cream" />
        <Input aria-label="Zona del cambio" value={zoneId} onChange={(event) => setZoneId(event.target.value)} className="min-h-11 bg-cream" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => act({ action: "propose", id: current.id, proposedDate: date, proposedTime: time, proposedZoneId: zoneId })}>Proponer horario</Button>
        <Button
          type="button"
          variant="secondary"
          className="min-h-11"
          disabled={pending}
          onClick={() =>
            act({
              action: "reschedule",
              id: current.id,
              request: {
                date,
                time,
                partySize: current.partySize,
                zoneId,
                customerName: current.name,
                customerPhone: current.phone,
                customerEmail: "",
                notes: current.notes,
              },
            })
          }
        >
          Reagendar
        </Button>
      </div>
    </div>
  )
}

function AssignBox({ current, pending, act }: { current: Item; pending: boolean; act: (payload: Record<string, unknown>) => Promise<void> }) {
  const [tableId, setTableId] = useState(current.tableIds[0] ?? "")
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Input aria-label="Mesa" value={tableId} onChange={(event) => setTableId(event.target.value)} className="min-h-11 bg-cream" />
      <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => act({ action: "assign", id: current.id, tableIds: [tableId] })}>Asignar mesa</Button>
    </div>
  )
}

function freshLocalId(prefix: string) {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return `${prefix}${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("")}`
}

function FloorForm({ graph, pending, act }: { graph: Graph | null; pending: boolean; act: (payload: Record<string, unknown>) => Promise<void> }) {
  const [name, setName] = useState("")
  const [zoneId, setZoneId] = useState("")
  const [label, setLabel] = useState("")
  const [seats, setSeats] = useState("4")
  const [firstTable, setFirstTable] = useState("")
  const [secondTable, setSecondTable] = useState("")
  return (
    <div className="grid gap-4">
      <ul className="flex flex-col gap-2">
        {(graph?.zones ?? []).map((zone) => (
          <li key={zone.id} className="admin-card p-3 text-sm text-olive">{zone.data.name}</li>
        ))}
        {(graph?.tables ?? []).map((table) => (
          <li key={table.id} className="admin-card p-3 text-sm text-olive">{table.data.label} · {table.data.seatsMax} puestos</li>
        ))}
        {(graph?.zones ?? []).length === 0 ? <li className="text-sm text-olive-muted">Todavía no hay zonas.</li> : null}
      </ul>
      <form className="admin-card grid gap-3 p-4" onSubmit={(event) => { event.preventDefault(); void act({ action: "zone", id: freshLocalId("z"), input: { name, description: null, sortOrder: 1, status: "active", onlineReservable: true } }) }}>
        <Input aria-label="Nombre de la zona" value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 bg-cream" />
        <Button type="submit" className="min-h-11" disabled={pending}>Crear zona</Button>
      </form>
      <form className="admin-card grid gap-3 p-4" onSubmit={(event) => { event.preventDefault(); void act({ action: "table", id: freshLocalId("m"), input: { zoneId, label, seatsMin: 1, seatsMax: Number(seats), active: true, onlineReservable: true, combinable: true, sortOrder: 1, notes: "" } }) }}>
        <Input aria-label="Zona de la mesa" value={zoneId} onChange={(event) => setZoneId(event.target.value)} className="min-h-11 bg-cream" />
        <Input aria-label="Nombre de la mesa" value={label} onChange={(event) => setLabel(event.target.value)} className="min-h-11 bg-cream" />
        <Input aria-label="Capacidad" inputMode="numeric" value={seats} onChange={(event) => setSeats(event.target.value)} className="min-h-11 bg-cream" />
        <Button type="submit" className="min-h-11" disabled={pending}>Crear mesa</Button>
      </form>
      <form className="admin-card grid gap-3 p-4" onSubmit={(event) => { event.preventDefault(); void act({ action: "combination", id: freshLocalId("c"), input: { zoneId, tableIds: [firstTable, secondTable], label: "Juntas", active: true, onlineReservable: true, binding: "temporary", notes: "" } }) }}>
        <Input aria-label="Primera mesa" value={firstTable} onChange={(event) => setFirstTable(event.target.value)} className="min-h-11 bg-cream" />
        <Input aria-label="Segunda mesa" value={secondTable} onChange={(event) => setSecondTable(event.target.value)} className="min-h-11 bg-cream" />
        <Button type="submit" className="min-h-11" disabled={pending}>Crear combinación</Button>
      </form>
    </div>
  )
}

function AvailabilityForm({ graph, pending, act }: { graph: Graph | null; pending: boolean; act: (payload: Record<string, unknown>) => Promise<void> }) {
  const [date, setDate] = useState("")
  const [reason, setReason] = useState("")
  const dayStamp = useRef(0)
  return (
    <div className="grid gap-4">
      <ul className="flex flex-col gap-2">
        {(graph?.blocks ?? []).map((block) => <li key={block.id} className="admin-card p-3 text-sm text-olive">{block.data.date} · {block.data.reason}</li>)}
        {(graph?.exceptions ?? []).map((item) => <li key={item.id} className="admin-card p-3 text-sm text-olive">{item.data.date} · {item.data.kind}</li>)}
        {(graph?.blocks ?? []).length === 0 && (graph?.exceptions ?? []).length === 0 ? <li className="text-sm text-olive-muted">No hay bloqueos ni excepciones.</li> : null}
      </ul>
      <form className="admin-card grid gap-3 p-4" onSubmit={(event) => { event.preventDefault(); dayStamp.current += 1; void act({ action: "block", id: `b${dayStamp.current.toString(36)}`, input: { scope: "venue", targetId: null, date, startsAt: null, endsAt: null, reason, active: true } }) }}>
        <Input aria-label="Fecha del bloqueo" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="min-h-11 bg-cream" />
        <Input aria-label="Motivo" value={reason} onChange={(event) => setReason(event.target.value)} className="min-h-11 bg-cream" />
        <Button type="submit" className="min-h-11" disabled={pending}>Bloquear el día</Button>
      </form>
      <Button type="button" variant="secondary" className="min-h-11" disabled={pending || !date} onClick={() => { dayStamp.current += 1; void act({ action: "exception", id: `e${dayStamp.current.toString(36)}`, input: { date, kind: "closed", service: null, reservations: null, endsAt: null, zoneIds: null, tableIds: null, operationalCovers: null, note: "Cierre del día", active: true } }) }}>Cerrar ese día</Button>
    </div>
  )
}

function SettingsForm({ graph, pending, act }: { graph: Graph | null; pending: boolean; act: (payload: Record<string, unknown>) => Promise<void> }) {
  const policies = graph?.settings?.policies
  const capacity = graph?.settings?.capacity
  const [duration, setDuration] = useState(String(policies?.durationMinutes ?? 90))
  const [lead, setLead] = useState(String(policies?.minLeadMinutes ?? 60))
  const [days, setDays] = useState(String(policies?.maxLeadDays ?? 14))
  const [covers, setCovers] = useState(String(capacity?.operationalCovers ?? 40))
  const window = { opensAt: "12:00", closesAt: "23:00" }
  const reservations = { opensAt: "12:00", closesAt: "22:00" }
  const open = { closed: false, service: [window], reservations: [reservations] }
  return (
    <form
      className="admin-card grid gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        void act({
          action: "settings",
          input: {
            timeZone: "America/Santiago",
            configured: true,
            availability: "ready",
            week: { mon: open, tue: open, wed: open, thu: open, fri: open, sat: open, sun: open },
            policies: { minLeadMinutes: Number(lead), maxLeadDays: Number(days), durationMinutes: Number(duration), slotMinutes: 30, minParty: 1, maxParty: 8, toleranceMinutes: 15, confirmation: "manual" },
            capacity: { operationalCovers: Number(covers), onlineCovers: Math.floor(Number(covers) / 2), walkInCovers: Math.floor(Number(covers) / 2) },
          },
        })
      }}
    >
      <p className="text-sm text-olive-muted">Horario base de 12:00 a 23:00.</p>
      <Input aria-label="Duración en minutos" inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Anticipación mínima en minutos" inputMode="numeric" value={lead} onChange={(event) => setLead(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Días máximos de anticipación" inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value)} className="min-h-11 bg-cream" />
      <Input aria-label="Cupo operativo" inputMode="numeric" value={covers} onChange={(event) => setCovers(event.target.value)} className="min-h-11 bg-cream" />
      <Button type="submit" className="min-h-11" disabled={pending}>Guardar políticas</Button>
    </form>
  )
}

export { CasaOps }
