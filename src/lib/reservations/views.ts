import type { CancelledBy } from "@/lib/reservations/transitions"
import type { ReservationStatus, ReservationZone } from "@/lib/reservations/types"

type ReservationListItem = {
  id: string
  referenceCode: string
  status: ReservationStatus
  date: string
  preferredTime: string
  partySize: number
  preferredZone: ReservationZone
  customerName: string
  zoneLabel?: string
  customerEmail: string | null
  createdAt: string
  revision: number
  cancelledBy?: CancelledBy | null
}

type ReservationEvent = {
  action: string
  fromStatus: ReservationStatus | null
  toStatus: ReservationStatus
  actorUid: string | null
  at: string
  reason: string | null
}

type ReservationTrackingState =
  | { state: "missing" }
  | { state: "active" | "revoked" | "expired"; expiresOn: string | null }

type ReservationDetail = ReservationListItem & {
  requestCount: number | null
  customerPhone: string
  notes: string
  assignedTableIds: string[]
  proposedDate: string | null
  proposedTime: string | null
  proposedZone: ReservationZone | null
  updatedAt: string
  tableLabel: string | null
  internalNotes: string
  exceptionReason: string | null
  events: ReservationEvent[]
  tracking: ReservationTrackingState
  marketingConsent: boolean
}

type ReservationSummary = {
  pending: number | null
  confirmedToday: number | null
  upcoming: number | null
  attention: number | null
}

type PublicReceipt = {
  referenceCode: string
  status: "pending"
  date: string
  preferredTime: string
  partySize: number
  preferredZone: ReservationZone
}

const statusLabel: Record<ReservationStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  rejected: "Rechazada",
  reschedule_requested: "Cambio propuesto",
  cancelled: "Cancelada",
  arrived: "Llegó",
  completed: "Finalizada",
}

function reservationStatusLabel(status: ReservationStatus, cancelledBy?: CancelledBy | null) {
  if (status === "cancelled" && cancelledBy === "customer") return "Cliente canceló"
  return statusLabel[status]
}

export type {
  PublicReceipt,
  ReservationDetail,
  ReservationEvent,
  ReservationListItem,
  ReservationSummary,
  ReservationTrackingState,
}
export { reservationStatusLabel, statusLabel }
