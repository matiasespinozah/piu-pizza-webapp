"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Heading, Text } from "@/components/ui/typography"
import { loadCasaDesk, sendCasaDesk, type CasaDay, type CasaGraph } from "@/components/features/casa/admin/casa-desk-client"
import { defaultNotices, type PublicNotices, type ReceptionNoticeKey } from "@/lib/reservations/operations"

import "@/components/features/admin/admin-shell.css"

const dayLabels = [
  { id: "mon", label: "Lunes" },
  { id: "tue", label: "Martes" },
  { id: "wed", label: "Miércoles" },
  { id: "thu", label: "Jueves" },
  { id: "fri", label: "Viernes" },
  { id: "sat", label: "Sábado" },
  { id: "sun", label: "Domingo" },
] as const

type SectionId = "hours" | "rules" | "zones" | "messages"

function freshLocalId(prefix: string) {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return `${prefix}${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("")}`
}

function dayOf(graph: CasaGraph | null, id: string): CasaDay {
  return graph?.settings?.week?.[id] ?? { closed: false, service: [{ opensAt: "12:00", closesAt: "23:00" }], reservations: [{ opensAt: "12:00", closesAt: "22:00" }] }
}

function cloneNotices(source?: PublicNotices | null): PublicNotices {
  const base = defaultNotices()
  if (!source) return base
  return {
    full: { ...base.full, ...source.full },
    paused: { ...base.paused, ...source.paused },
    closedDay: { ...base.closedDay, ...source.closedDay },
    venueClosed: { ...base.venueClosed, ...source.venueClosed },
  }
}

function weekSummary(week: Record<string, CasaDay>) {
  const openDays = dayLabels.filter((day) => week[day.id] && !week[day.id].closed)
  if (openDays.length === 0) return "Todos los días cerrados"
  const first = week[openDays[0].id]
  const service = first.service[0]
  const same = openDays.every((day) => {
    const row = week[day.id]
    const rowService = row.service[0]
    const rowRes = row.reservations[0]
    return rowService?.opensAt === service?.opensAt && rowService?.closesAt === service?.closesAt && rowRes?.closesAt === first.reservations[0]?.closesAt
  })
  const names = openDays.map((day) => day.label.slice(0, 3)).join(", ")
  if (!same || !service) return `${openDays.length} días con horario propio`
  const last = first.reservations[0]?.closesAt ? ` · última reserva ${first.reservations[0].closesAt}` : ""
  return `${names} · ${service.opensAt}–${service.closesAt}${last}`
}

function zonesSummary(graph: CasaGraph | null, covers: string, maxParty: string) {
  const zones = graph?.zones.filter((zone) => zone.data.status === "active") ?? []
  if (zones.length === 0) return `${covers} personas en el local · hasta ${maxParty} por reserva`
  if (zones.length === 1) {
    return `${zones[0].data.name} · ${covers} personas · hasta ${maxParty} por reserva`
  }
  return zones
    .map((zone) => `${zone.data.name} hasta ${maxParty} por reserva`)
  .join(" · ")
}

function CasaSettingsBoard() {
  const [graph, setGraph] = useState<CasaGraph | null>(null)
  const [week, setWeek] = useState<Record<string, CasaDay>>({})
  const [duration, setDuration] = useState("90")
  const [lead, setLead] = useState("60")
  const [days, setDays] = useState("14")
  const [maxParty, setMaxParty] = useState("8")
  const [covers, setCovers] = useState("40")
  const [notices, setNotices] = useState<PublicNotices>(() => defaultNotices())
  const [open, setOpen] = useState<SectionId | null>(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState(false)
  const [zoneName, setZoneName] = useState("")
  const [tableZone, setTableZone] = useState("")
  const [tableLabel, setTableLabel] = useState("")
  const [seats, setSeats] = useState("4")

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
        setMaxParty(String(next?.settings?.policies.maxParty ?? 8))
        setCovers(String(next?.settings?.capacity.operationalCovers ?? 40))
        setNotices(cloneNotices(next?.settings?.notices))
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
    setMessage("")
    try {
      await sendCasaDesk(payload)
      const body = await loadCasaDesk("settings")
      setGraph(body.operations?.graph ?? null)
      setMessage("Cambios guardados.")
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  function saveSettings() {
    const online = Math.max(0, Math.min(Number(covers), Math.floor(Number(covers) / 2)))
    const walkIn = Math.max(0, Number(covers) - online)
    void act({
      action: "settings",
      input: {
        timeZone: "America/Santiago",
        configured: true,
        availability: "ready",
        week,
        policies: {
          minLeadMinutes: Number(lead),
          maxLeadDays: Number(days),
          durationMinutes: Number(duration),
          slotMinutes: 30,
          minParty: 1,
          maxParty: Number(maxParty),
          toleranceMinutes: 15,
          confirmation: "manual",
        },
        capacity: { operationalCovers: Number(covers), onlineCovers: online, walkInCovers: walkIn },
        notices,
      },
    })
  }

  function setNotice(key: ReceptionNoticeKey, text: string) {
    setNotices((current) => ({ ...current, [key]: { ...current[key], enabled: true, text } }))
  }

  const leadHours = Number.isFinite(Number(lead)) ? Math.round(Number(lead) / 60) : null

  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 grid-cols-1 gap-3 lg:max-w-[76rem] lg:grid-cols-2 lg:items-start lg:gap-4">
      <header className="lg:col-span-2">
        <Heading as="h1" size="h3">
          Configuración
        </Heading>
        <Text tone="muted">La pausa y el día completo se manejan en Mesas.</Text>
      </header>

      <div className="lg:col-span-2 empty:hidden" aria-live="polite">
        {message ? <p className="rounded-xl bg-olive-hover px-4 py-3 text-sm font-semibold">{message}</p> : null}
        {error ? (
          <p role="alert" className="rounded-xl border border-olive-soft px-4 py-3 text-sm">
            {error}
          </p>
        ) : null}
      </div>

      <ConfigCard title="Horarios de atención" summary={weekSummary(week)} open={open === "hours"} onToggle={() => setOpen(open === "hours" ? null : "hours")} pending={pending} onSave={saveSettings} wide>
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

      <ConfigCard
        title="Reglas de reservas"
        summary={`${duration} min por reserva · entre semana ${leadHours == null ? "sin anticipación definida" : `${leadHours} h`}`}
        open={open === "rules"}
        onToggle={() => setOpen(open === "rules" ? null : "rules")}
        pending={pending}
        onSave={saveSettings}
      >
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
        <p className="text-sm text-olive-muted">La anticipación se cambia aquí. La recepción se pausa en Reservas.</p>
      </ConfigCard>

      <ConfigCard title="Zonas y personas" summary={zonesSummary(graph, covers, maxParty)} open={open === "zones"} onToggle={() => setOpen(open === "zones" ? null : "zones")} pending={pending} onSave={saveSettings}>
        <Field>
          <FieldLabel htmlFor="covers">Personas en el local</FieldLabel>
          <Input id="covers" inputMode="numeric" className="admin-control max-w-40" value={covers} onChange={(event) => setCovers(event.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="max-party">Personas por reserva</FieldLabel>
          <Input id="max-party" inputMode="numeric" className="admin-control max-w-40" value={maxParty} onChange={(event) => setMaxParty(event.target.value)} />
        </Field>
        <p className="text-xs text-olive-muted">El cliente no pasa de este número. El personal no tiene este tope.</p>
        <ul className="flex flex-col gap-2">
          {(graph?.zones ?? []).map((zone) => (
            <li key={zone.id} className="rounded-xl bg-cream px-3 py-2 text-sm font-semibold text-olive">
              {zone.data.name}
            </li>
          ))}
          {(graph?.tables ?? []).map((table) => (
            <li key={table.id} className="rounded-xl bg-cream px-3 py-2 text-sm text-olive">
              {table.data.label} · {table.data.seatsMax} puestos
            </li>
          ))}
        </ul>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Input aria-label="Nombre de la zona" value={zoneName} onChange={(event) => setZoneName(event.target.value)} className="admin-control" />
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !zoneName} onClick={() => void act({ action: "zone", id: freshLocalId("z"), input: { name: zoneName, description: null, sortOrder: 1, status: "active", onlineReservable: true } })}>
            Crear zona
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <select aria-label="Zona de la mesa" value={tableZone} onChange={(event) => setTableZone(event.target.value)} className="admin-control">
            {(graph?.zones ?? []).map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.data.name}
              </option>
            ))}
          </select>
          <Input aria-label="Nombre de la mesa" value={tableLabel} onChange={(event) => setTableLabel(event.target.value)} className="admin-control" />
          <Input aria-label="Capacidad" inputMode="numeric" value={seats} onChange={(event) => setSeats(event.target.value)} className="admin-control" />
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !tableZone || !tableLabel} onClick={() => void act({ action: "table", id: freshLocalId("m"), input: { zoneId: tableZone, label: tableLabel, seatsMin: 1, seatsMax: Number(seats), active: true, onlineReservable: true, combinable: true, sortOrder: 1, notes: "" } })}>
            Crear mesa
          </Button>
        </div>
        <Link href="/casa-admin/reservas" className="inline-flex h-11 items-center text-sm font-semibold text-terracotta">
          Pausa y fechas completas en Reservas
        </Link>
      </ConfigCard>

      <ConfigCard
        title="Mensajes al cliente"
        summary="Recepción pausada, día completo, día sin reservas y local cerrado."
        open={open === "messages"}
        onToggle={() => setOpen(open === "messages" ? null : "messages")}
        pending={pending}
        onSave={saveSettings}
      >
        <NoticeField id="notice-paused" label="Recepción pausada" value={notices.paused.text} onChange={(text) => setNotice("paused", text)} />
        <NoticeField id="notice-full" label="Día completo" value={notices.full.text} onChange={(text) => setNotice("full", text)} />
        <NoticeField id="notice-closed" label="Día sin reservas" value={notices.closedDay.text} onChange={(text) => setNotice("closedDay", text)} />
        <NoticeField id="notice-venue" label="Local cerrado" value={notices.venueClosed.text} onChange={(text) => setNotice("venueClosed", text)} />
      </ConfigCard>

      <section className="admin-card p-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-bold">Usuarios y permisos</h2>
        <p className="mt-1 text-sm text-olive-strong">Las cuentas del equipo todavía no se crean desde el sitio.</p>
        <Link href="/casa-admin/personal" className="mt-2 inline-flex h-11 items-center text-sm font-semibold text-terracotta">
          Ver el estado de Personal
        </Link>
      </section>
    </div>
  )
}

function NoticeField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea id={id} rows={3} value={value} onChange={(event) => onChange(event.target.value)} className="admin-control" />
    </Field>
  )
}

function ConfigCard({
  title,
  summary,
  open,
  onToggle,
  onSave,
  pending,
  wide = false,
  disabled = false,
  children,
}: {
  title: string
  summary: string
  open: boolean
  onToggle: () => void
  onSave: () => void
  pending: boolean
  wide?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <section className={cn("admin-card p-4", wide && "lg:col-span-2")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-lg font-bold">{title}</h2>
          <p className="mt-1 text-sm text-olive-strong">{summary}</p>
        </div>
        <Button type="button" variant="secondary" className="admin-action-secondary h-11 shrink-0" aria-expanded={open} onClick={onToggle}>
          {open ? "Cerrar" : "Editar"}
        </Button>
      </div>
      {open ? (
        <div className="mt-4 flex flex-col gap-3 border-t border-olive-line pt-4">
          {children}
          <Button type="button" className="h-11" loading={pending} disabled={disabled} onClick={onSave}>
            Guardar
          </Button>
        </div>
      ) : null}
    </section>
  )
}

export { CasaSettingsBoard }