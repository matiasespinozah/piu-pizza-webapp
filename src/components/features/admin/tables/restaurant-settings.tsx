"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Heading, Text } from "@/components/ui/typography"
import type { OperationRules, SectorTables } from "@/lib/reservations/operations"
import type { WeekSchedule, Weekday } from "@/lib/reservations/schedule"

import "../admin-shell.css"
import { Status } from "./floor-editor"
import { dayLabels, defaultTablesTransport, partyCount, peopleCapacity, sectorProblem, useTablesDraft, whole, type TablesDraftTransport } from "./tables-draft"

type SectionId = "hours" | "rules" | "zones" | "messages"

function RestaurantSettings({
  rules,
  confirmedCount,
  preview = false,
  singleSector = false,
  tablesTransport = defaultTablesTransport,
  reservasHref = "/admin/reservas",
  personalHref = "/admin/personal",
}: {
  rules: OperationRules
  confirmedCount: number
  preview?: boolean
  /** Casa: un solo cupo web sin etiquetas de zona. */
  singleSector?: boolean
  tablesTransport?: TablesDraftTransport
  reservasHref?: string
  personalHref?: string
}) {
  const form = useTablesDraft(rules, confirmedCount, preview, tablesTransport)
  const { draft, setDraft } = form
  const [open, setOpen] = useState<SectionId | null>(null)
  const minutes = draft.serviceMinutes ?? 90
  const problem = sectorProblem(draft.sectors)
  const save = (section: "hours" | "rules" | "zones" | "messages") => void form.save(draft, section, form.confirmCritical)

  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 grid-cols-1 gap-3 lg:max-w-[76rem] lg:grid-cols-2 lg:items-start lg:gap-4">
      <header className="lg:col-span-2">
        <Heading as="h1" size="h3">
          Configuración
        </Heading>
        <Text tone="muted">{singleSector ? "La pausa y el día completo se manejan en Reservas." : "La pausa y el día completo se manejan en Mesas."}</Text>
      </header>
      <div className="lg:col-span-2">
        <Status form={form} />
      </div>

      <ConfigCard
        title="Horarios de atención"
        summary={weekSummary(draft.week)}
        open={open === "hours"}
        onToggle={() => setOpen(open === "hours" ? null : "hours")}
        pending={form.pending}
        onSave={() => save("hours")}
        wide
      >
        <p className="text-sm text-olive-muted">La última reserva es el último horario que el cliente puede pedir en línea. El local puede seguir abierto después.</p>
        <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-x-6">
          {dayLabels.map((day) => {
            const row = draft.week[day.id]
            return (
              <li key={day.id} className="flex flex-col gap-2 border-t border-olive-line pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-heading font-bold">{day.label}</span>
                  <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                    <Checkbox checked={row.open} onCheckedChange={(checked) => setWeek(setDraft, draft.week, day.id, { open: checked === true })} />
                    Abierto
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Field>
                    <FieldLabel htmlFor={`${day.id}-open`}>Apertura</FieldLabel>
                    <Input id={`${day.id}-open`} type="time" className="admin-control" value={row.opensAt} onChange={(event) => setWeek(setDraft, draft.week, day.id, { opensAt: event.target.value })} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${day.id}-close`}>Cierre</FieldLabel>
                    <Input id={`${day.id}-close`} type="time" className="admin-control" value={row.closesAt} onChange={(event) => setWeek(setDraft, draft.week, day.id, { closesAt: event.target.value })} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${day.id}-last`}>Última reserva</FieldLabel>
                    <Input
                      id={`${day.id}-last`}
                      type="time"
                      className="admin-control"
                      value={row.lastSeatingTime ?? ""}
                      onChange={(event) => setWeek(setDraft, draft.week, day.id, { lastSeatingTime: event.target.value || null })}
                    />
                  </Field>
                </div>
              </li>
            )
          })}
        </ul>
      </ConfigCard>

      <ConfigCard
        title="Reglas de reservas"
        summary={`${minutes} min por reserva · entre semana ${draft.anticipation.weekdayLeadHours == null ? "sin anticipación definida" : `${draft.anticipation.weekdayLeadHours} h`}`}
        open={open === "rules"}
        onToggle={() => setOpen(open === "rules" ? null : "rules")}
        pending={form.pending}
        onSave={() => save("rules")}
      >
        <Field>
          <FieldLabel htmlFor="service-minutes">Duración de cada reserva, en minutos</FieldLabel>
          <Input
            id="service-minutes"
            inputMode="numeric"
            className="admin-control max-w-40"
            value={String(minutes)}
            onChange={(event) => {
              const value = Number(event.target.value)
              setDraft({ ...draft, serviceMinutes: Number.isInteger(value) ? value : draft.serviceMinutes })
            }}
          />
        </Field>
        <p className="text-sm text-olive-muted">
          Corte de fin de semana: {draft.anticipation.weekendPreviousDayCutoff ?? "sin definir"}. La anticipación no se cambia aquí. La recepción se pausa en Mesas.
        </p>
      </ConfigCard>

      <ConfigCard
        title={singleSector ? "Capacidad y personas" : "Zonas y personas"}
        summary={
          singleSector
            ? `${draft.sectors.salon.web} personas en el local · hasta ${draft.maxParty.salon} por reserva`
            : `Salón ${draft.sectors.salon.web} personas, hasta ${draft.maxParty.salon} por reserva · Terraza ${draft.sectors.terrace.web} personas, hasta ${draft.maxParty.terrace} por reserva`
        }
        open={open === "zones"}
        onToggle={() => setOpen(open === "zones" ? null : "zones")}
        pending={form.pending}
        disabled={Boolean(problem)}
        onSave={() => save("zones")}
      >
        <div className={cn("grid gap-3", !singleSector && "sm:grid-cols-2")}>
          <SectorFields
            title={singleSector ? "Capacidad general" : "Salón"}
            value={draft.sectors.salon}
            party={draft.maxParty.salon}
            onChange={(salon) =>
              setDraft((current) => ({
                ...current,
                sectors: { salon, terrace: singleSector ? { total: 0, web: 0 } : current.sectors.terrace },
                maxParty: singleSector ? { salon: current.maxParty.salon, terrace: current.maxParty.salon } : current.maxParty,
              }))
            }
            onParty={(salon) =>
              setDraft((current) => ({
                ...current,
                maxParty: singleSector ? { salon, terrace: salon } : { ...current.maxParty, salon },
              }))
            }
          />
          {!singleSector ? (
            <SectorFields
              title="Terraza"
              value={draft.sectors.terrace}
              party={draft.maxParty.terrace}
              onChange={(terrace) => setDraft((current) => ({ ...current, sectors: { ...current.sectors, terrace } }))}
              onParty={(terrace) => setDraft((current) => ({ ...current, maxParty: { ...current.maxParty, terrace } }))}
            />
          ) : null}
        </div>
        {problem ? <FieldError>{problem}</FieldError> : null}
        <Link href={reservasHref} className="inline-flex h-11 items-center text-sm font-semibold text-terracotta">
          Pausa y fechas completas en Reservas
        </Link>
      </ConfigCard>

      <ConfigCard
        title="Mensajes al cliente"
        summary="Recepción pausada, día completo, día sin reservas y local cerrado."
        open={open === "messages"}
        onToggle={() => setOpen(open === "messages" ? null : "messages")}
        pending={form.pending}
        onSave={() => save("messages")}
      >
        <NoticeField id="notice-paused" label="Recepción pausada" value={draft.notices.paused.text} onChange={(text) => setNotice(setDraft, "paused", text)} />
        <NoticeField id="notice-full" label="Día completo" value={draft.notices.full.text} onChange={(text) => setNotice(setDraft, "full", text)} />
        <NoticeField id="notice-closed" label="Día sin reservas" value={draft.notices.closedDay.text} onChange={(text) => setNotice(setDraft, "closedDay", text)} />
        <NoticeField id="notice-venue" label="Local cerrado" value={draft.notices.venueClosed.text} onChange={(text) => setNotice(setDraft, "venueClosed", text)} />
      </ConfigCard>

      <section className="admin-card p-4 lg:col-span-2">
        <h2 className="font-heading text-lg font-bold">Usuarios y permisos</h2>
        <p className="mt-1 text-sm text-olive-strong">Las cuentas del equipo todavía no se crean desde el sitio.</p>
        <Link href={personalHref} className="mt-2 inline-flex h-11 items-center text-sm font-semibold text-terracotta">
          Ver el estado de Personal
        </Link>
      </section>
    </div>
  )
}

function ConfigCard({
  title,
  summary,
  open,
  onToggle,
  onSave,
  pending,
  disabled = false,
  wide = false,
  children,
}: {
  title: string
  summary: string
  open: boolean
  onToggle: () => void
  onSave: () => void
  pending: boolean
  disabled?: boolean
  wide?: boolean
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

function weekSummary(week: OperationRules["week"]) {
  const openDays = dayLabels.filter((day) => week[day.id].open)
  if (openDays.length === 0) return "Todos los días cerrados"
  const first = week[openDays[0].id]
  const same = openDays.every((day) => week[day.id].opensAt === first.opensAt && week[day.id].closesAt === first.closesAt)
  const names = openDays.map((day) => day.label.slice(0, 3)).join(", ")
  if (!same) return `${openDays.length} días con horario propio`
  const last = first.lastSeatingTime ? ` · última reserva ${first.lastSeatingTime}` : ""
  return `${names} · ${first.opensAt}–${first.closesAt}${last}`
}

function SectorFields({
  title,
  value,
  party,
  onChange,
  onParty,
}: {
  title: string
  value: SectorTables
  party: number
  onChange: (value: SectorTables) => void
  onParty: (value: number) => void
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-cream p-3">
      <span className="font-heading font-bold">{title}</span>
      <Field>
        <FieldLabel htmlFor={`${title}-party`}>Personas por reserva</FieldLabel>
        <Input id={`${title}-party`} inputMode="numeric" className="h-11 bg-surface-raised" value={String(party)} onChange={(event) => onParty(partyCount(event.target.value, party))} />
      </Field>
      <p className="text-xs text-olive-muted">El cliente no pasa de este número. El personal no tiene este tope.</p>
      <Field>
        <FieldLabel htmlFor={`${title}-total`}>Mesas</FieldLabel>
        <Input id={`${title}-total`} inputMode="numeric" className="h-11 bg-surface-raised" value={String(value.total)} onChange={(event) => onChange({ ...value, total: whole(event.target.value, value.total) })} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${title}-web`}>Personas</FieldLabel>
        <Input id={`${title}-web`} inputMode="numeric" className="h-11 bg-surface-raised" value={String(value.web)} onChange={(event) => onChange({ ...value, web: peopleCapacity(event.target.value, value.web) })} />
      </Field>
      <p className="text-xs text-olive-muted">Cuántas personas pueden estar reservadas a la vez. Las mesas se acomodan en el local.</p>
    </div>
  )
}

function NoticeField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea id={id} rows={3} value={value} onChange={(event) => onChange(event.target.value)} />
    </Field>
  )
}

function setWeek(
  setDraft: (value: OperationRules | ((current: OperationRules) => OperationRules)) => void,
  week: WeekSchedule,
  day: Weekday,
  patch: Partial<WeekSchedule[Weekday]>,
) {
  setDraft((current) => ({ ...current, week: { ...week, [day]: { ...week[day], ...patch } } }))
}

function setNotice(
  setDraft: (value: OperationRules | ((current: OperationRules) => OperationRules)) => void,
  key: keyof OperationRules["notices"],
  text: string,
) {
  setDraft((current) => ({ ...current, notices: { ...current.notices, [key]: { ...current.notices[key], enabled: true, text } } }))
}

export { RestaurantSettings }
