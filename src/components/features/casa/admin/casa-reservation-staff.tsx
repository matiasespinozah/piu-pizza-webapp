"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Ban, CalendarCheck, CalendarClock, Check, CheckCheck, CircleCheck, Link2, MessageCircle, Phone, X, XCircle, type LucideIcon } from "lucide-react"
import { cn } from "cn"

import { DetailFact, DetailSection, ReservationHistory } from "@/components/features/admin/reservations/reservation-admin-ui"
import { ReservationStatusBadge } from "@/components/features/reservations/reservation-status-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import { casaTrackingHref } from "@/lib/casa/reservations/tracking-link"
import { requestCountLabel } from "@/lib/reservations/email"
import { formatVisitDate } from "@/lib/reservations/schedule"
import type { StaffAction } from "@/lib/reservations/transitions"
import type { ReservationDetail, ReservationListItem } from "@/lib/reservations/views"
import { statusLabel } from "@/lib/reservations/views"
import { normalizeChileMobile } from "@/lib/reservations/validation"

const actionLabel: Record<string, string> = {
  received: "Recibida",
  confirm: "Confirmó",
  reject: "Rechazó",
  propose: "Propuso un cambio",
  cancel: "Canceló",
  arrive: "Marcó llegada",
  complete: "Finalizó",
  reschedule: "Reagendó",
  note: "Anotó",
  assign: "Anotó una etiqueta",
  tracking_issued: "Generó un enlace",
  tracking_revoked: "Revocó el enlace",
}

const confirmLabel: Partial<Record<StaffAction, string>> = {
  confirm: "Sí, confirmar",
  reject: "Sí, rechazar",
  cancel: "Sí, cancelar",
  arrive: "Sí, marcar llegada",
  complete: "Sí, finalizar",
}

async function patchReservation(id: string, body: Record<string, unknown>) {
  const response = await fetch(`/api/casa/admin/reservations/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", [casaRequestHeader]: casaRequestValue },
    body: JSON.stringify(body),
  })
  const payload = (await response.json().catch(() => null)) as { message?: string; code?: string; trackingToken?: string } | null
  return { ok: response.ok, payload }
}

function CasaReservationQuickActions({ item }: { item: ReservationListItem }) {
  const router = useRouter()
  const [armed, setArmed] = useState<StaffAction | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const { id, status, revision } = item
  const deciding = status === "pending" || status === "reschedule_requested"
  const reopening = status === "rejected"
  const canArrive = status === "confirmed"

  async function run(action: StaffAction) {
    if (armed !== action) {
      setArmed(action)
      setMessage("")
      return
    }
    setPending(true)
    setMessage("")
    try {
      const result = await patchReservation(id, { action, revision, reason: "" })
      if (!result.ok) {
        const hint = result.payload?.code?.startsWith("capacity_") ? " Abre la reserva para autorizarla con un motivo." : ""
        setMessage(`${result.payload?.message || "No se pudo guardar el cambio."}${hint}`)
        setArmed(null)
        return
      }
      setArmed(null)
      router.refresh()
    } catch {
      setMessage("No se pudo guardar el cambio.")
    } finally {
      setPending(false)
    }
  }

  if (!deciding && !canArrive && !reopening) return null

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {deciding || reopening ? (
          <Button type="button" size="sm" className="h-11 min-w-0" disabled={pending} onClick={() => void run("confirm")}>
            <Check aria-hidden />
            {armed === "confirm" ? "Sí, confirmar" : "Confirmar"}
          </Button>
        ) : null}
        {canArrive ? (
          <Button type="button" size="sm" className="h-11 min-w-0" disabled={pending} onClick={() => void run("arrive")}>
            <Check aria-hidden />
            {armed === "arrive" ? "Sí, llegó" : "Llegó"}
          </Button>
        ) : null}
        {deciding ? (
          <Button type="button" variant="secondary" size="sm" className="h-11 min-w-0 text-status-closed" disabled={pending} onClick={() => void run("reject")}>
            <X aria-hidden />
            {armed === "reject" ? "Sí, rechazar" : "Rechazar"}
          </Button>
        ) : null}
        <Button type="button" variant="secondary" size="sm" className="admin-action-secondary h-11 min-w-0" disabled={pending} onClick={() => setRescheduleOpen(true)}>
          <CalendarClock aria-hidden />
          Reagendar
        </Button>
      </div>
      <CasaRescheduleSheet
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        id={item.id}
        revision={item.revision}
        referenceCode={item.referenceCode}
        customerName={item.customerName}
        partySize={item.partySize}
        date={item.date}
        time={item.preferredTime}
      />
      {message ? (
        <p className="text-xs font-semibold text-status-closed" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  )
}

function CasaReservationActions({ reservation }: { reservation: ReservationDetail }) {
  const router = useRouter()
  const [armed, setArmed] = useState<StaffAction | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [reason, setReason] = useState("")
  const [exceptionCode, setExceptionCode] = useState("")
  const [rescheduleOpen, setRescheduleOpen] = useState(false)

  async function run(action: StaffAction, exceptionConfirmed = false) {
    if (!exceptionConfirmed && armed !== action) {
      setArmed(action)
      setMessage("")
      setExceptionCode("")
      return
    }
    setPending(true)
    setMessage("")
    try {
      const result = await patchReservation(reservation.id, {
        action,
        revision: reservation.revision,
        reason,
        exceptionConfirmed,
        proposedZone: "salon",
      })
      if (!result.ok) {
        if (result.payload?.code?.startsWith("capacity_")) {
          setExceptionCode(result.payload.code)
          setArmed(action)
          setMessage(`${result.payload.message} Si ya lo evaluaste, anota el motivo y autoriza la excepción.`)
          return
        }
        setMessage(result.payload?.message || "No se pudo guardar el cambio.")
        setArmed(null)
        setExceptionCode("")
        return
      }
      setArmed(null)
      setExceptionCode("")
      router.refresh()
    } catch {
      setMessage("No se pudo guardar el cambio. Revisa la solicitud otra vez.")
    } finally {
      setPending(false)
    }
  }

  const status = reservation.status
  const finished = status === "cancelled" || status === "completed"
  const canConfirm = status === "pending" || status === "reschedule_requested" || status === "rejected"
  const canReschedule = !finished && status !== "arrived"
  const canReject = status === "pending" || status === "reschedule_requested"
  const canCancel = status === "pending" || status === "confirmed" || status === "reschedule_requested" || status === "arrived"

  function actionButton({
    action,
    label,
    icon: Icon,
    variant = "secondary",
    danger = false,
  }: {
    action: StaffAction
    label: string
    icon: LucideIcon
    variant?: "primary" | "secondary"
    danger?: boolean
  }) {
    const isArmed = armed === action
    return (
      <Button
        type="button"
        variant={variant}
        className={cn("h-12 w-full", danger && "text-status-closed", isArmed && "ring-2 ring-offset-2 ring-offset-surface-raised", isArmed && (danger ? "ring-status-closed" : "ring-olive"))}
        disabled={pending}
        aria-pressed={isArmed}
        onClick={() => void run(action)}
      >
        <Icon aria-hidden />
        {isArmed ? confirmLabel[action] : label}
      </Button>
    )
  }

  if (finished) return null

  return (
    <div className="flex flex-col gap-3">
      {armed === "reject" || armed === "cancel" || exceptionCode ? (
        <Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={160} placeholder={exceptionCode ? "Por qué se autoriza la excepción" : "Motivo, opcional"} aria-label="Motivo" className="bg-cream" />
      ) : null}
      {canConfirm ? actionButton({ action: "confirm", label: "Confirmar", icon: CalendarCheck, variant: "primary" }) : null}
      {status === "confirmed" ? actionButton({ action: "arrive", label: "Marcar llegada", icon: CheckCheck, variant: "primary" }) : null}
      {status === "arrived" ? actionButton({ action: "complete", label: "Finalizar atención", icon: CircleCheck, variant: "primary" }) : null}
      {canReschedule ? (
        <Button type="button" variant="secondary" className="h-12 w-full" disabled={pending} onClick={() => setRescheduleOpen(true)}>
          <CalendarClock aria-hidden />
          Reagendar
        </Button>
      ) : null}
      <CasaRescheduleSheet
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        id={reservation.id}
        revision={reservation.revision}
        referenceCode={reservation.referenceCode}
        customerName={reservation.customerName}
        partySize={reservation.partySize}
        date={reservation.date}
        time={reservation.preferredTime}
      />
      {canReject || canCancel ? (
        <div className="grid grid-cols-2 gap-2">
          {canReject ? actionButton({ action: "reject", label: "Rechazar", icon: XCircle, danger: true }) : null}
          {canCancel ? actionButton({ action: "cancel", label: "Cancelar", icon: Ban, danger: true }) : null}
        </div>
      ) : null}
      {exceptionCode ? (
        <Button type="button" className="h-12" disabled={pending || reason.trim().length < 8} onClick={() => void run(armed ?? "confirm", true)}>
          Autorizar excepción
        </Button>
      ) : null}
      {armed ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-olive-hover px-3 py-2">
          <p className="text-xs text-olive-strong">Toca otra vez para confirmar. Queda registrado a tu nombre.</p>
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setArmed(null)}>
            Volver
          </Button>
        </div>
      ) : null}
      {message ? (
        <p className="text-sm font-semibold text-status-closed" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  )
}

function CasaTrackingPanel({ reservation }: { reservation: ReservationDetail }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [link, setLink] = useState("")

  async function copyLink() {
    setPending(true)
    setMessage("")
    try {
      const result = await patchReservation(reservation.id, { action: "share_tracking", revision: reservation.revision })
      if (!result.ok || typeof result.payload?.trackingToken !== "string") {
        setMessage(result.payload?.message || "No se pudo copiar el enlace.")
        return
      }
      const url = new URL(casaTrackingHref(result.payload.trackingToken), window.location.origin).href
      setLink(url)
      try {
        await navigator.clipboard.writeText(url)
        setMessage("Enlace copiado. Pégalo en un correo o en WhatsApp.")
      } catch {
        setMessage("No se pudo copiar solo. Selecciona el enlace y cópialo.")
      }
      router.refresh()
    } catch {
      setMessage("No se pudo copiar el enlace.")
    } finally {
      setPending(false)
    }
  }

  async function revokeLink() {
    setPending(true)
    setMessage("")
    try {
      const result = await patchReservation(reservation.id, { action: "revoke_tracking", revision: reservation.revision })
      if (!result.ok) {
        setMessage(result.payload?.message || "No se pudo revocar el enlace.")
        return
      }
      setLink("")
      setMessage("El enlace anterior dejó de servir. Puedes generar otro.")
      router.refresh()
    } catch {
      setMessage("No se pudo revocar el enlace.")
    } finally {
      setPending(false)
    }
  }

  return (
    <DetailSection icon={Link2} title="Seguimiento del cliente">
      <Button type="button" variant="secondary" className="h-12 w-full" disabled={pending} onClick={() => void copyLink()}>
        <Link2 aria-hidden />
        Copiar enlace de seguimiento
      </Button>
      <Button type="button" variant="secondary" className="h-12 w-full" disabled={pending} onClick={() => void revokeLink()}>
        Revocar enlace
      </Button>
      {reservation.tracking?.state === "revoked" ? <p className="text-sm text-olive-muted">El enlace vigente está revocado.</p> : null}
      {link ? <p className="text-sm break-all text-olive-strong">{link}</p> : null}
      {message ? <p className="text-sm font-semibold text-olive">{message}</p> : null}
    </DetailSection>
  )
}

function CasaNoteField({ reservation }: { reservation: ReservationDetail }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(reservation.internalNotes)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  if (!editing) {
    return (
      <button
        type="button"
        className="flex min-h-11 w-full flex-col items-start rounded-xl bg-cream px-3 py-3 text-left"
        onClick={() => {
          setValue(reservation.internalNotes)
          setEditing(true)
        }}
      >
        <span className="text-sm whitespace-pre-line text-olive-strong">{reservation.internalNotes || "Todavía no hay una nota del equipo."}</span>
        <span className="mt-1 text-sm text-olive-muted">Toca para {reservation.internalNotes ? "editarla" : "escribir una"}. Es opcional.</span>
      </button>
    )
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        setPending(true)
        setError("")
        void patchReservation(reservation.id, { action: "note", revision: reservation.revision, internalNotes: value, reason: "" })
          .then((result) => {
            if (!result.ok) {
              setError(result.payload?.message || "No se pudo guardar.")
              return
            }
            setEditing(false)
            router.refresh()
          })
          .catch(() => setError("No se pudo guardar."))
          .finally(() => setPending(false))
      }}
    >
      <Textarea value={value} maxLength={280} rows={3} aria-label="Nota interna" className="min-h-24 bg-cream" onChange={(event) => setValue(event.target.value)} />
      <div className="flex gap-2">
        <Button type="submit" className="h-11 flex-1" disabled={pending}>
          Guardar nota
        </Button>
        <Button type="button" variant="secondary" className="h-11" disabled={pending} onClick={() => setEditing(false)}>
          Cancelar
        </Button>
      </div>
      {error ? <p className="text-sm font-semibold text-status-closed">{error}</p> : null}
    </form>
  )
}

function CasaStaffDetail({ detail, backHref }: { detail: ReservationDetail; backHref: string }) {
  return (
    <article id="detalle" className="admin-card scroll-mt-4 overflow-hidden">
      <header className="flex flex-col gap-3 px-4 py-4 sm:px-5">
        <Link href={backHref} className="inline-flex h-11 items-center gap-1 self-start text-sm font-semibold text-olive lg:hidden">
          <ArrowLeft aria-hidden className="size-4" />
          Volver a la lista
        </Link>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-heading text-2xl leading-tight font-extrabold break-words text-olive">{detail.customerName}</h2>
            <p className="mt-0.5 font-label text-xs tracking-[0.14em] text-olive-muted">{detail.referenceCode}</p>
          </div>
          <ReservationStatusBadge status={detail.status} label={statusLabel[detail.status]} size="md" />
        </div>
      </header>
      <DetailSection icon={CalendarCheck} title="Visita">
        <dl className="grid grid-cols-2 gap-2">
          <DetailFact label="Fecha" value={formatVisitDate(detail.date)} wide />
          <DetailFact label="Hora" value={detail.preferredTime} />
          <DetailFact label="Personas" value={String(detail.partySize)} wide />
        </dl>
        {detail.tableLabel ? <p className="text-sm text-olive-muted">Etiqueta: {detail.tableLabel}</p> : null}
        {detail.exceptionReason ? <p className="text-sm text-terracotta">Excepción: {detail.exceptionReason}</p> : null}
      </DetailSection>
      <DetailSection icon={Phone} title="Contacto">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-cream p-2 pl-3">
          <p className="min-w-0 truncate font-heading text-base font-bold text-olive">{detail.customerPhone}</p>
          <Button asChild className="h-11 shrink-0 rounded-xl bg-status-done-solid hover:bg-status-done-solid/90">
            <a href={`tel:${detail.customerPhone.replaceAll(" ", "")}`}>
              <Phone aria-hidden />
              Llamar
            </a>
          </Button>
        </div>
        <p className="text-xs text-olive-muted">Abre el teléfono. No avisa al cliente.</p>
        {detail.customerEmail ? (
          <div className="rounded-xl bg-cream px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-olive">{detail.customerEmail}</p>
            {detail.requestCount ? <p className="mt-1 text-xs text-olive-muted">{requestCountLabel(detail.requestCount)}</p> : null}
          </div>
        ) : null}
        <p className="text-xs text-olive-muted">{detail.marketingConsent ? "Acepta promociones por correo" : "Sin autorización de promociones"}</p>
      </DetailSection>
      <DetailSection icon={MessageCircle} title="Observaciones">
        {detail.notes ? (
          <p className="rounded-xl border-l-2 border-terracotta bg-cream px-3 py-2.5 text-sm whitespace-pre-line text-olive-strong">{detail.notes}</p>
        ) : (
          <p className="text-sm text-olive-muted">Sin observaciones.</p>
        )}
      </DetailSection>
      <DetailSection icon={MessageCircle} title="Nota interna">
        <CasaNoteField key={`nota-${detail.revision}`} reservation={detail} />
      </DetailSection>
      <DetailSection icon={Check} title="Acciones">
        <CasaReservationActions key={detail.revision} reservation={detail} />
      </DetailSection>
      <CasaTrackingPanel reservation={detail} />
      <DetailSection icon={CalendarClock} title="Historial">
        <ReservationHistory events={detail.events} actionLabel={actionLabel} />
      </DetailSection>
    </article>
  )
}

function absoluteTrackingHref(token: string) {
  const path = casaTrackingHref(token)
  if (typeof window === "undefined") return path
  return new URL(path, window.location.origin).href
}

function whatsappHref(phone: string, name: string, url: string) {
  const digits = phone.replace(/\D/g, "")
  const text = `Hola ${name.trim()}, reagendamos tu reserva en Casa PIÙ. Quedó pendiente de confirmación. Puedes ver el estado aquí: ${url}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function CasaRescheduleSheet({
  open,
  onOpenChange,
  id,
  revision,
  referenceCode,
  customerName,
  partySize,
  date,
  time,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  id: string
  revision: number
  referenceCode: string
  customerName: string
  partySize: number
  date: string
  time: string
}) {
  const router = useRouter()
  const [visitDate, setVisitDate] = useState(date)
  const [visitTime, setVisitTime] = useState(time)
  const [phone, setPhone] = useState("")
  const [currentRevision, setCurrentRevision] = useState(revision)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)
  const [link, setLink] = useState("")
  const resetKey = open ? `${id}|${revision}|${date}|${time}` : ""
  const [appliedKey, setAppliedKey] = useState(resetKey)
  if (resetKey !== appliedKey) {
    setAppliedKey(resetKey)
    if (resetKey) {
      setVisitDate(date)
      setVisitTime(time)
      setCurrentRevision(revision)
      setPhone("")
      setSaved(false)
      setLink("")
      setError("")
    }
  }

  useEffect(() => {
    if (!open) return
    let active = true
    void fetch(`/api/casa/admin/reservations/${id}`, { cache: "no-store", headers: { [casaRequestHeader]: casaRequestValue } })
      .then(async (response) => (response.ok ? ((await response.json()) as { reservation?: { customerPhone?: string; revision?: number } }) : null))
      .then((body) => {
        if (!active || !body?.reservation) return
        if (typeof body.reservation.customerPhone === "string") setPhone(body.reservation.customerPhone)
        if (typeof body.reservation.revision === "number") setCurrentRevision(body.reservation.revision)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [open, id])

  async function save() {
    setPending(true)
    setError("")
    try {
      const result = await patchReservation(id, {
        action: "reschedule",
        revision: currentRevision,
        proposedDate: visitDate,
        proposedTime: visitTime,
        proposedZone: "salon",
        reason: "",
      })
      if (!result.ok) {
        setError(result.payload?.message || "No se pudo reagendar.")
        return
      }
      setLink(typeof result.payload?.trackingToken === "string" ? absoluteTrackingHref(result.payload.trackingToken) : "")
      setSaved(true)
      router.refresh()
    } catch {
      setError("No se pudo reagendar. Revisa la solicitud otra vez.")
    } finally {
      setPending(false)
    }
  }

  const mobile = normalizeChileMobile(phone)
  const sendHref = saved && link && mobile ? whatsappHref(mobile, customerName, link) : ""

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85dvh] w-full min-w-0 max-w-full overflow-x-hidden overflow-y-auto rounded-t-2xl pb-safe">
        <SheetHeader>
          <SheetTitle>Reagendar</SheetTitle>
          <SheetDescription>
            {customerName} · {partySize} {partySize === 1 ? "persona" : "personas"} · {referenceCode}. Al guardar queda pendiente de confirmación.
          </SheetDescription>
        </SheetHeader>
        {saved ? (
          <div className="flex flex-col gap-3 px-4">
            <p className="rounded-xl bg-status-waiting-soft px-4 py-3 text-sm font-semibold text-status-waiting">
              La visita quedó para el {visitDate} a las {visitTime}. El cliente la verá pendiente, sin confirmar.
            </p>
            {link ? <p className="text-sm break-all text-olive-strong">{link}</p> : <p className="text-sm text-olive-muted">La reagenda se guardó.</p>}
            {sendHref ? (
              <Button asChild className="h-12">
                <a href={sendHref} target="_blank" rel="noopener noreferrer">
                  <MessageCircle aria-hidden />
                  Enviar enlace al cliente
                </a>
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3 px-4">
            <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold text-olive">
              Día
              <Input type="date" value={visitDate} onChange={(event) => setVisitDate(event.target.value)} aria-label="Día de la reserva" className="bg-cream" />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold text-olive">
              Hora
              <Input type="time" value={visitTime} onChange={(event) => setVisitTime(event.target.value)} aria-label="Hora de la reserva" className="bg-cream" />
            </label>
          </div>
        )}
        {error ? (
          <p role="alert" className="px-4 text-sm font-semibold text-status-closed">
            {error}
          </p>
        ) : null}
        <SheetFooter>
          {saved ? (
            <Button type="button" variant="secondary" className="h-12" onClick={() => onOpenChange(false)}>
              Listo
            </Button>
          ) : (
            <Button type="button" className="h-12" disabled={pending || !visitDate || !visitTime} onClick={() => void save()}>
              Guardar reagendación
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

export { CasaReservationQuickActions, CasaStaffDetail }
