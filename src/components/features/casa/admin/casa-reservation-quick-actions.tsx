"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { CalendarClock, Check, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { sendCasaDesk } from "@/components/features/casa/admin/casa-desk-client"
import type { ReservationListItem } from "@/lib/reservations/views"

function CasaReservationQuickActions({
  item,
  onChanged,
}: {
  item: ReservationListItem
  onChanged: () => Promise<void>
}) {
  const router = useRouter()
  const [armed, setArmed] = useState<"confirm" | "reject" | "arrive" | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const { id, status } = item
  const deciding = status === "pending" || status === "reschedule_requested"
  const reopening = status === "rejected"
  const canArrive = status === "confirmed"

  async function run(action: "confirm" | "reject" | "arrive") {
    if (armed !== action) {
      setArmed(action)
      setMessage("")
      return
    }
    setPending(true)
    setMessage("")
    try {
      await sendCasaDesk({ action, id, revision: item.revision })
      setArmed(null)
      await onChanged()
      router.refresh()
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "No se pudo guardar el cambio.")
      setArmed(null)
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
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="admin-action-secondary h-11 min-w-0"
          disabled={pending}
          onClick={() => router.push(`/casa-admin/reservas?id=${id}#detalle`)}
        >
          <CalendarClock aria-hidden />
          Reagendar
        </Button>
      </div>
      {message ? (
        <p className="text-xs font-semibold text-status-closed" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  )
}

export { CasaReservationQuickActions }