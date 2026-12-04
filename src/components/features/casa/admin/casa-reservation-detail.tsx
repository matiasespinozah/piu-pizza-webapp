"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, CalendarDays, Contact, History, MessageSquareText, Phone, Table2, Zap } from "lucide-react"

import { DetailFact, DetailSection, ReservationHistory } from "@/components/features/admin/reservations/reservation-admin-ui"
import { casaActionLabel, casaEventsToHistory } from "@/lib/casa/admin/reservation-events"
import { ReservationStatusBadge } from "@/components/features/reservations/reservation-status-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatVisitDate } from "@/lib/reservations/schedule"
import { statusLabel } from "@/lib/reservations/views"
import { casaReservationStatus } from "@/lib/casa/admin/reservation-list"

import type { CasaGraph, CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"

function CasaReservationDetail({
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
  const status = casaReservationStatus(item.status)
  const [notes, setNotes] = useState(item.notes)
  const [date, setDate] = useState(item.proposedDate || item.date)
  const [time, setTime] = useState(item.proposedTime || item.time)
  const [zoneId, setZoneId] = useState(item.zoneId || zones[0]?.id || "")
  const [tableId, setTableId] = useState(item.tableIds[0] ?? "")
  const tableLabel = tables.find((table) => table.id === tableId)?.data.label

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
              <a href={`tel:${item.phone.replaceAll(" ", "")}`}>
                <Phone aria-hidden />
                Llamar
              </a>
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-olive-muted">Abre el teléfono. No avisa al cliente.</p>
      </DetailSection>

      <DetailSection icon={MessageSquareText} title="Observaciones">
        {item.notes ? (
          <p className="rounded-xl border-l-2 border-terracotta bg-cream px-3 py-2.5 text-sm whitespace-pre-line text-olive-strong">{item.notes}</p>
        ) : (
          <p className="text-sm text-olive-muted">Sin observaciones.</p>
        )}
        {item.proposedDate ? <p className="text-sm text-olive">Propuesta: {item.proposedDate} {item.proposedTime}</p> : null}
      </DetailSection>

      <DetailSection icon={Table2} title="Mesa">
        <p className="text-sm font-semibold text-olive">{tableLabel || "Sin mesa asignada"}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select aria-label="Mesa" value={tableId} onChange={(event) => setTableId(event.target.value)} className="admin-control">
            <option value="">Sin mesa</option>
            {tables.map((table) => (
              <option key={table.id} value={table.id}>
                {table.data.label}
              </option>
            ))}
          </select>
          <Button type="button" variant="secondary" className="h-11" disabled={pending || !tableId} onClick={() => void act({ action: "assign", id: item.id, tableIds: [tableId] })}>
            Asignar mesa
          </Button>
        </div>
      </DetailSection>

      <DetailSection icon={MessageSquareText} title="Nota interna">
        <Input aria-label="Nota" value={notes} onChange={(event) => setNotes(event.target.value)} className="admin-control" />
        <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "note", id: item.id, notes })}>
          Guardar nota
        </Button>
      </DetailSection>

      <DetailSection icon={Zap} title="Acciones">
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="h-11" disabled={pending} onClick={() => void act({ action: "confirm", id: item.id })}>
            Confirmar
          </Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "reject", id: item.id })}>
            Rechazar
          </Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "cancel", id: item.id })}>
            Cancelar
          </Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "arrive", id: item.id })}>
            Llegó
          </Button>
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "complete", id: item.id })}>
            Finalizar
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input aria-label="Nueva fecha" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="admin-control" />
          <Input aria-label="Nueva hora" value={time} onChange={(event) => setTime(event.target.value)} className="admin-control" />
          <select aria-label="Zona del cambio" value={zoneId} onChange={(event) => setZoneId(event.target.value)} className="admin-control">
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.data.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => void act({ action: "propose", id: item.id, proposedDate: date, proposedTime: time, proposedZoneId: zoneId })}>
            Proponer horario
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-11"
            disabled={pending}
            onClick={() =>
              void act({
                action: "reschedule",
                id: item.id,
                request: {
                  date,
                  time,
                  partySize: item.partySize,
                  zoneId,
                  customerName: item.name,
                  customerPhone: item.phone,
                  customerEmail: "",
                  notes: item.notes,
                },
              })
            }
          >
            Reagendar
          </Button>
        </div>
      </DetailSection>

      <DetailSection icon={History} title="Historial">
        <ReservationHistory events={[]} actionLabel={{}} />
      </DetailSection>
    </article>
  )
}

export { CasaReservationDetail }