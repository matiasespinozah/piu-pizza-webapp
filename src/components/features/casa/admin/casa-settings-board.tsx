"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Heading, Text } from "@/components/ui/typography"
import { loadCasaDesk, sendCasaDesk, type CasaDay, type CasaGraph } from "@/components/features/casa/admin/casa-desk-client"

const dayLabels = [
  { id: "mon", label: "Lunes" },
  { id: "tue", label: "Martes" },
  { id: "wed", label: "Miércoles" },
  { id: "thu", label: "Jueves" },
  { id: "fri", label: "Viernes" },
  { id: "sat", label: "Sábado" },
  { id: "sun", label: "Domingo" },
] as const

type SectionId = "hours" | "rules" | "zones"

function freshLocalId(prefix: string) {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return `${prefix}${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("")}`
}

function dayOf(graph: CasaGraph | null, id: string): CasaDay {
  return graph?.settings?.week?.[id] ?? { closed: false, service: [{ opensAt: "12:00", closesAt: "23:00" }], reservations: [{ opensAt: "12:00", closesAt: "22:00" }] }
}

function CasaSettingsBoard() {
  const [graph, setGraph] = useState<CasaGraph | null>(null)
  const [week, setWeek] = useState<Record<string, CasaDay>>({})
  const [duration, setDuration] = useState("90")
  const [lead, setLead] = useState("60")
  const [days, setDays] = useState("14")
  const [covers, setCovers] = useState("40")
  const [open, setOpen] = useState<SectionId | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [zoneName, setZoneName] = useState("")
  const [tableZone, setTableZone] = useState("")
  const [tableLabel, setTableLabel] = useState("")
  const [seats, setSeats] = useState("4")
  const [blockDate, setBlockDate] = useState("")

  useEffect(() => {
    let gone = false
    loadCasaDesk("settings")
      .then((body) => {
        if (gone) return
        const next = body.operations?.graph ?? null
        setGraph(next)
        const loaded: Record<string, CasaDay> = {}
        for (const day of dayLabels) loaded[day.id] = dayOf(next, day.id)
        setWeek(loaded)
        setDuration(String(next?.settings?.policies.durationMinutes ?? 90))
        setLead(String(next?.settings?.policies.minLeadMinutes ?? 60))
        setDays(String(next?.settings?.policies.maxLeadDays ?? 14))
        setCovers(String(next?.settings?.capacity.operationalCovers ?? 40))
        setTableZone(next?.zones[0]?.id ?? "")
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
      const body = await loadCasaDesk("settings")
      setGraph(body.operations?.graph ?? null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  function saveSettings() {
    const online = Math.floor(Number(covers) / 2)
    void act({
      action: "settings",
      input: {
        timeZone: "America/Santiago",
        configured: true,
        availability: "ready",
        week,
        policies: { minLeadMinutes: Number(lead), maxLeadDays: Number(days), durationMinutes: Number(duration), slotMinutes: 30, minParty: 1, maxParty: 8, toleranceMinutes: 15, confirmation: "manual" },
        capacity: { operationalCovers: Number(covers), onlineCovers: online, walkInCovers: Number(covers) - online },
      },
    })
  }

  const openDays = dayLabels.filter((day) => week[day.id] && !week[day.id].closed)
  const first = openDays[0] ? week[openDays[0].id] : null
  const summary = !first ? "Todos los días cerrados" : `${openDays.map((day) => day.label.slice(0, 3)).join(", ")} · ${first.service[0]?.opensAt ?? ""}–${first.service[0]?.closesAt ?? ""}`

  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 grid-cols-1 gap-3 lg:max-w-[76rem] lg:grid-cols-2 lg:items-start lg:gap-4">
      <header className="lg:col-span-2">
        <Heading as="h1" size="h3">Configuración</Heading>
        <Text tone="muted">La pausa y el día completo se manejan aquí, para Casa.</Text>
      </header>
      {error ? <p className="text-sm font-semibold text-terracotta lg:col-span-2">{error}</p> : null}
      <section className="admin-card p-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-bold">Día completo</h2>
        <p className="mt-1 text-sm text-olive-strong">Cierra un día o lo bloquea. Las reservas ya confirmadas siguen en Reservas.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <Input aria-label="Fecha" type="date" value={blockDate} onChange={(event) => setBlockDate(event.target.value)} className="admin-control" />
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !blockDate} onClick={() => void act({ action: "exception", id: freshLocalId("e"), input: { date: blockDate, kind: "closed", service: null, reservations: null, endsAt: null, zoneIds: null, tableIds: null, operationalCovers: null, note: "Cierre del día", active: true } })}>Cerrar ese día</Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !blockDate} onClick={() => void act({ action: "block", id: freshLocalId("b"), input: { scope: "venue", targetId: null, date: blockDate, startsAt: null, endsAt: null, reason: "Bloqueo del día", active: true } })}>Bloquear</Button>
        </div>
      </section>
      <ConfigCard title="Horarios de atención" summary={summary} open={open === "hours"} onToggle={() => setOpen(open === "hours" ? null : "hours")} pending={pending} onSave={saveSettings} wide>
        <p className="text-sm text-olive-muted">La última reserva es el último horario que el cliente puede pedir en línea. El local puede seguir abierto después.</p>
        <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-x-6">
          {dayLabels.map((day) => {
            const row = week[day.id]
            if (!row) return null
            const service = row.service[0] ?? { opensAt: "12:00", closesAt: "23:00" }
            const reservations = row.reservations[0] ?? service
            return (
              <li key={day.id} className="flex flex-col gap-2 border-t border-olive-line pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-heading font-bold">{day.label}</span>
                  <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                    <Checkbox checked={!row.closed} onCheckedChange={(checked) => setWeek((current) => ({ ...current, [day.id]: { ...row, closed: checked !== true, service: checked === true ? [service] : [], reservations: checked === true ? [reservations] : [] } }))} />
                    Abierto
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Field>
                    <FieldLabel htmlFor={`${day.id}-open`}>Apertura</FieldLabel>
                    <Input id={`${day.id}-open`} type="time" className="admin-control" value={service.opensAt} onChange={(event) => setWeek((current) => ({ ...current, [day.id]: { ...row, closed: false, service: [{ ...service, opensAt: event.target.value }], reservations: [reservations] } }))} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${day.id}-close`}>Cierre</FieldLabel>
                    <Input id={`${day.id}-close`} type="time" className="admin-control" value={service.closesAt} onChange={(event) => setWeek((current) => ({ ...current, [day.id]: { ...row, closed: false, service: [{ ...service, closesAt: event.target.value }], reservations: [reservations] } }))} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${day.id}-last`}>Última reserva</FieldLabel>
                    <Input id={`${day.id}-last`} type="time" className="admin-control" value={reservations.closesAt} onChange={(event) => setWeek((current) => ({ ...current, [day.id]: { ...row, reservations: [{ opensAt: service.opensAt, closesAt: event.target.value }] } }))} />
                  </Field>
                </div>
              </li>
            )
          })}
        </ul>
      </ConfigCard>
      <ConfigCard title="Reglas de reservas" summary={`${duration} min por reserva · anticipación ${lead} min`} open={open === "rules"} onToggle={() => setOpen(open === "rules" ? null : "rules")} pending={pending} onSave={saveSettings}>
        <Field>
          <FieldLabel htmlFor="service-minutes">Duración de cada reserva, en minutos</FieldLabel>
          <Input id="service-minutes" inputMode="numeric" className="admin-control max-w-40" value={duration} onChange={(event) => setDuration(event.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="lead-minutes">Anticipación mínima, en minutos</FieldLabel>
          <Input id="lead-minutes" inputMode="numeric" className="admin-control max-w-40" value={lead} onChange={(event) => setLead(event.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="lead-days">Días máximos de anticipación</FieldLabel>
          <Input id="lead-days" inputMode="numeric" className="admin-control max-w-40" value={days} onChange={(event) => setDays(event.target.value)} />
        </Field>
      </ConfigCard>
      <ConfigCard title="Zonas y personas" summary={`${graph?.zones.length ?? 0} zonas · ${covers} personas en el local`} open={open === "zones"} onToggle={() => setOpen(open === "zones" ? null : "zones")} pending={pending} onSave={saveSettings}>
        <Field>
          <FieldLabel htmlFor="covers">Personas en el local</FieldLabel>
          <Input id="covers" inputMode="numeric" className="admin-control max-w-40" value={covers} onChange={(event) => setCovers(event.target.value)} />
        </Field>
        <ul className="flex flex-col gap-2">
          {(graph?.zones ?? []).map((zone) => <li key={zone.id} className="rounded-xl bg-cream px-3 py-2 text-sm font-semibold text-olive">{zone.data.name}</li>)}
          {(graph?.tables ?? []).map((table) => <li key={table.id} className="rounded-xl bg-cream px-3 py-2 text-sm text-olive">{table.data.label} · {table.data.seatsMax} puestos</li>)}
        </ul>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Input aria-label="Nombre de la zona" value={zoneName} onChange={(event) => setZoneName(event.target.value)} className="admin-control" />
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !zoneName} onClick={() => void act({ action: "zone", id: freshLocalId("z"), input: { name: zoneName, description: null, sortOrder: 1, status: "active", onlineReservable: true } })}>Crear zona</Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <select aria-label="Zona de la mesa" value={tableZone} onChange={(event) => setTableZone(event.target.value)} className="admin-control">
            {(graph?.zones ?? []).map((zone) => <option key={zone.id} value={zone.id}>{zone.data.name}</option>)}
          </select>
          <Input aria-label="Nombre de la mesa" value={tableLabel} onChange={(event) => setTableLabel(event.target.value)} className="admin-control" />
          <Input aria-label="Capacidad" inputMode="numeric" value={seats} onChange={(event) => setSeats(event.target.value)} className="admin-control" />
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !tableZone || !tableLabel} onClick={() => void act({ action: "table", id: freshLocalId("m"), input: { zoneId: tableZone, label: tableLabel, seatsMin: 1, seatsMax: Number(seats), active: true, onlineReservable: true, combinable: true, sortOrder: 1, notes: "" } })}>Crear mesa</Button>
        </div>
        <Link href="/casa-admin/reservas" className="inline-flex h-11 items-center text-sm font-semibold text-terracotta">Pausa y fechas completas en Reservas</Link>
      </ConfigCard>
      <section className="admin-card p-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-bold">Usuarios y permisos</h2>
        <p className="mt-1 text-sm text-olive-strong">Las cuentas del equipo de Casa se crean en Personal.</p>
        <Link href="/casa-admin/personal" className="mt-2 inline-flex h-11 items-center text-sm font-semibold text-terracotta">Ver el estado de Personal</Link>
      </section>
    </div>
  )
}

function ConfigCard({ title, summary, open, onToggle, onSave, pending, wide = false, children }: { title: string; summary: string; open: boolean; onToggle: () => void; onSave: () => void; pending: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <section className={cn("admin-card p-4", wide && "lg:col-span-2")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-lg font-bold">{title}</h2>
          <p className="mt-1 text-sm text-olive-strong">{summary}</p>
        </div>
        <Button type="button" variant="secondary" className="admin-action-secondary h-11 shrink-0" aria-expanded={open} onClick={onToggle}>{open ? "Cerrar" : "Editar"}</Button>
      </div>
      {open ? (
        <div className="mt-4 flex flex-col gap-3 border-t border-olive-line pt-4">
          {children}
          <Button type="button" className="h-11" loading={pending} onClick={onSave}>Guardar</Button>
        </div>
      ) : null}
    </section>
  )
}

export { CasaSettingsBoard }
