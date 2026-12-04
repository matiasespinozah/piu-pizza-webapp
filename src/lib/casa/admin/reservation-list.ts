import type { ReservationListItem } from "@/lib/reservations/views"
import type { ReservationStatus } from "@/lib/reservations/types"

import type { CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"

const knownStatus: ReservationStatus[] = [
  "pending",
  "confirmed",
  "rejected",
  "reschedule_requested",
  "cancelled",
  "arrived",
  "completed",
]

function casaReservationStatus(value: string): ReservationStatus {
  return knownStatus.includes(value as ReservationStatus) ? (value as ReservationStatus) : "pending"
}

function casaToListItem(item: CasaReservationItem): ReservationListItem {
  return {
    id: item.id,
    referenceCode: item.publicCode,
    status: casaReservationStatus(item.status),
    date: item.date,
    preferredTime: item.time,
    partySize: item.partySize,
    preferredZone: "salon",
    zoneLabel: item.zoneName || "Sin zona",
    customerName: item.name,
    customerEmail: null,
    createdAt: item.createdAt || item.date,
    revision: item.revision ?? 1,
  }
}

export { casaReservationStatus, casaToListItem }