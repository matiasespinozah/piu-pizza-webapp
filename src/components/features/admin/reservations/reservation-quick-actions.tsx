"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { CalendarClock, Check, UserX, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ReservationRescheduleSheet } from "@/components/features/admin/reservations/reservation-reschedule-sheet"
import { staffJsonHeaders, useReservationStaffClient } from "@/components/features/admin/reservations/reservation-staff-client"
import type { StaffAction } from "@/lib/reservations/transitions"
import type { ReservationListItem } from "@/lib/reservations/views"

function ReservationQuickActions({ item }: { item: ReservationListItem }) {
  const router = useRouter()
  const staff = useReservationStaffClient()
  const [armed, setArmed] = useState<StaffAction | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const { id, status, revision } = item
  const deciding = status === "pending" || status === "reschedule_requested"
  const reopening = status === "rejected"
  const canArrive = status === "confirmed"

  async function run(action: StaffAction, reason = "") {
    if (armed !== action) {
      setArmed(action)
      setMessage("")
      return
    }
    setPending(true)
    setMessage("")
    try {
      const response = await fetch(staff.itemPath(id), {
        method: "PATCH",
        headers: staffJsonHeaders(staff),
        body: JSON.stringify({ action, revision, reason }),
      })
      const body = (await response.json().catch(() => null)) as { message?: string; code?: string } | null
      if (!response.ok) {
        const hint = body?.code?.startsWith("capacity_") ? " Abre la reserva para autorizarla con un motivo." : ""
        setMessage(`${body?.message || "No se pudo guardar el cambio."}${hint}`)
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
      <div className={canArrive ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}>
        {deciding || reopening ? (
          <Button type="button" size="sm" className="h-11 min-w-0" disabled={pending} onClick={() => void run("confirm")}>
            <Check aria-hidden />
            {armed === "confirm" ? "Sí, confirmar" : "Confirmar"}
          </Button>
        ) : null}
        {canArrive ? (
          <Button type="button" size="sm" className="h-11 min-w-0 px-1.5 text-xs sm:px-3 sm:text-sm" disabled={pending} onClick={() => void run("arrive")}>
            <Check aria-hidden />
            {armed === "arrive" ? "Sí, llegó" : "Llegó"}
          </Button>
        ) : null}
        {canArrive ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-11 min-w-0 px-1.5 text-xs text-status-closed sm:px-3 sm:text-sm"
            disabled={pending}
            onClick={() => void run("cancel", "No llegó")}
          >
            <UserX aria-hidden />
            {armed === "cancel" ? "Sí, no llegó" : "No llegó"}
          </Button>
        ) : null}
        {deciding ? (
          <Button type="button" variant="secondary" size="sm" className="h-11 min-w-0 text-status-closed" disabled={pending} onClick={() => void run("reject")}>
            <X aria-hidden />
            {armed === "reject" ? "Sí, rechazar" : "Rechazar"}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={canArrive ? "admin-action-secondary h-11 min-w-0 px-1.5 text-xs sm:px-3 sm:text-sm" : "admin-action-secondary h-11 min-w-0"}
          disabled={pending}
          onClick={() => setRescheduleOpen(true)}
        >
          <CalendarClock aria-hidden />
          Reagendar
        </Button>
      </div>
      <ReservationRescheduleSheet
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        id={item.id}
        revision={item.revision}
        referenceCode={item.referenceCode}
        customerName={item.customerName}
        partySize={item.partySize}
        date={item.date}
        time={item.preferredTime}
        zone={item.preferredZone}
      />
      {message ? (
        <p className="text-xs font-semibold text-status-closed" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  )
}

export { ReservationQuickActions }
