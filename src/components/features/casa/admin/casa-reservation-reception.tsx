"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { sendCasaDesk } from "@/components/features/casa/admin/casa-desk-client"

function freshLocalId(prefix: string) {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return `${prefix}${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("")}`
}

function CasaReservationReception({
  serviceDate,
  closedForDate,
  onChanged,
}: {
  serviceDate: string
  closedForDate: boolean
  onChanged: () => Promise<void>
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  function openDate(next: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) return
    const search = new URLSearchParams(window.location.search)
    search.set("serviceDate", next)
    router.push(`/casa-admin/reservas?${search.toString()}`)
  }

  async function toggleDay(closed: boolean) {
    setPending(true)
    setMessage("")
    setError("")
    try {
      if (closed) {
        await sendCasaDesk({
          action: "exception",
          id: freshLocalId("e"),
          input: {
            date: serviceDate,
            kind: "closed",
            service: null,
            reservations: null,
            endsAt: null,
            zoneIds: null,
            tableIds: null,
            operationalCovers: null,
            note: "Cierre del día",
            active: true,
          },
        })
        setMessage("Ese día quedó cerrado para reservas.")
      } else {
        await sendCasaDesk({
          action: "block",
          id: freshLocalId("b"),
          input: {
            scope: "venue",
            targetId: null,
            date: serviceDate,
            startsAt: null,
            endsAt: null,
            reason: "Reapertura manual",
            active: false,
          },
        })
        setMessage("Ese día volvió a estar abierto.")
      }
      await onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div className="admin-card flex min-w-0 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-olive-muted uppercase">Reservas online</p>
            <p className="font-heading text-xl font-extrabold text-olive">Pausadas</p>
          </div>
          <ReceptionSwitch checked={false} disabled aria-label="Reservas online en pausa" />
        </div>
        <p className="text-sm text-olive-muted">Casa PIÙ todavía no recibe solicitudes desde experiencias. Las reservas se cargan desde este panel.</p>
      </div>

      <div className="admin-card flex min-w-0 flex-col gap-3 p-4">
        <label className="flex flex-col gap-1 text-sm font-semibold text-olive">
          Fecha
          <Input type="date" value={serviceDate} onChange={(event) => openDate(event.target.value)} aria-label="Fecha para cerrar las reservas online" className="bg-cream" />
        </label>
        {closedForDate ? (
          <Button type="button" className="h-12" variant="secondary" disabled={pending} onClick={() => void toggleDay(false)}>
            Abrir este día
          </Button>
        ) : (
          <Button type="button" className="h-12" disabled={pending} onClick={() => void toggleDay(true)}>
            Cerrar un día
          </Button>
        )}
      </div>

      <div className="lg:col-span-2 empty:hidden" aria-live="polite">
        {message ? <p className="rounded-xl bg-olive-hover px-4 py-3 text-sm font-semibold text-olive">{message}</p> : null}
        {error ? (
          <p role="alert" className="rounded-xl bg-status-closed-soft px-4 py-3 text-sm font-semibold text-status-closed">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  )
}

function ReceptionSwitch({
  checked,
  disabled,
  "aria-label": ariaLabel,
}: {
  checked: boolean
  disabled?: boolean
  "aria-label"?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? (checked ? "Reservas online activas" : "Reservas online en pausa")}
      disabled={disabled}
      className={cn(
        "relative h-11 w-[4.75rem] shrink-0 rounded-full p-1 shadow-tactile transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
        checked ? "bg-status-good-solid" : "bg-olive-soft",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "block size-9 rounded-full bg-popover shadow-lift transition-transform",
          checked ? "translate-x-8" : "translate-x-0",
        )}
      />
    </button>
  )
}

export { CasaReservationReception }