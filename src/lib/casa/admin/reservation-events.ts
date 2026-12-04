import type { ReservationEvent } from "@/lib/reservations/views"
import type { ReservationStatus } from "@/lib/reservations/types"

type CasaStoredEvent = { type: string; at: string }

const statusAfter: Record<string, ReservationStatus> = {
  created: "pending",
  confirm: "confirmed",
  confirmed: "confirmed",
  reject: "rejected",
  rejected: "rejected",
  cancel: "cancelled",
  cancelled: "cancelled",
  reschedule: "confirmed",
  rescheduled: "confirmed",
  propose: "reschedule_requested",
  arrive: "arrived",
  arrived: "arrived",
  complete: "completed",
  completed: "completed",
  note: "pending",
  assign: "pending",
}

export const casaActionLabel: Record<string, string> = {
  created: "Recibida",
  confirm: "Confirmó",
  confirmed: "Confirmó",
  reject: "Rechazó",
  rejected: "Rechazó",
  propose: "Propuso un cambio",
  cancel: "Canceló",
  cancelled: "Canceló",
  arrive: "Marcó llegada",
  arrived: "Marcó llegada",
  complete: "Finalizó",
  completed: "Finalizó",
  reschedule: "Reagendó",
  rescheduled: "Reagendó",
  note: "Anotó",
  assign: "Asignó mesa",
}

function parseStoredEvents(raw: unknown): CasaStoredEvent[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null
      const row = item as { type?: unknown; at?: unknown }
      const type = typeof row.type === "string" ? row.type : ""
      const at = typeof row.at === "string" ? row.at : ""
      if (!type || !at) return null
      return { type, at }
    })
    .filter((item): item is CasaStoredEvent => item !== null)
}

function casaEventsToHistory(raw: unknown): ReservationEvent[] {
  const stored = parseStoredEvents(raw)
  let status: ReservationStatus = "pending"
  return stored.map((item) => {
    const fromStatus = status
    const toStatus = statusAfter[item.type] ?? status
    status = toStatus
    return {
      action: item.type,
      fromStatus,
      toStatus,
      actorUid: null,
      at: item.at,
      reason: null,
    }
  })
}

export { casaEventsToHistory, parseStoredEvents }
export type { CasaStoredEvent }