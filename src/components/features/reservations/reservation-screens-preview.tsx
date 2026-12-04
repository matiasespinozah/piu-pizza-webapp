"use client"

import { ReservationListCard } from "@/components/features/admin/reservations/reservation-admin-ui"
import { ReservationDetailPanel } from "@/components/features/admin/reservations/reservation-detail-panel"
import { ReservationStatusBadge } from "@/components/features/reservations/reservation-status-badge"
import { ReservationCodeForm } from "@/components/features/reservations/reservation-code-form"
import { ReservationStatusCard } from "@/components/features/reservations/reservation-status-card"
import { ReservationSuccess } from "@/components/features/reservations/reservation-success"
import { ReservationVenueCallout } from "@/components/features/reservations/reservation-venue-callout"
import type { ReservationStatus } from "@/lib/reservations/types"
import { statusLabel } from "@/lib/reservations/views"

import "@/app/reservas/reservas.css"

const sampleToken = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const statuses: ReservationStatus[] = ["pending", "reschedule_requested", "confirmed", "arrived", "completed", "rejected", "cancelled"]
const cardStatuses: ReservationStatus[] = ["pending", "confirmed", "arrived", "rejected"]

function sampleStatus(status: ReservationStatus) {
  return {
    referenceCode: "PIU-1234",
    status,
    date: "2026-11-13",
    time: "20:00",
    partySize: 4,
    zone: "terrace" as const,
    updatedAt: null,
    proposal: null,
  }
}

/** Solo para el muestrario: datos de ejemplo, sin llamadas al servidor. */
function ReservationScreensPreview() {
  return (
    <div className="flex flex-col gap-8">
      <section className="grid max-w-xl gap-3" aria-label="Aviso de local en reservas">
        <ReservationVenueCallout venueId="restaurant" phase="intro" />
        <ReservationVenueCallout venueId="casa" phase="intro" />
        <ReservationVenueCallout venueId="restaurant" phase="confirm" />
        <ReservationVenueCallout venueId="casa" phase="confirm" />
      </section>
      <div className="flex flex-wrap gap-2">
        {statuses.map((status) => (
          <ReservationStatusBadge key={status} status={status} label={statusLabel[status]} />
        ))}
      </div>

      <div className="grid max-w-xl gap-2.5">
        {statuses.map((status, index) => (
          <ReservationListCard
            key={status}
            href="#"
            selected={index === 0}
            item={{
              id: status,
              referenceCode: `PIU-10${index}2`,
              status,
              date: "2026-11-13",
              preferredTime: "20:30",
              partySize: 2 + index,
              preferredZone: index % 2 ? "terrace" : "salon",
              customerName: "Camila Rojas",
              customerEmail: index === 0 ? "camila@correo.cl" : null,
              createdAt: "2026-11-08T21:10:00.000Z",
              revision: 1,
            }}
          />
        ))}
      </div>

      <ReservationDetailPanel
        backHref="#"
        className="max-w-sm"
        detail={{
          id: "preview",
          referenceCode: "PIU-1002",
          status: "pending",
          date: "2026-11-13",
          preferredTime: "20:30",
          partySize: 4,
          preferredZone: "terrace",
          customerName: "Camila Rojas",
          customerEmail: "camila@correo.cl",
          requestCount: 2,
          createdAt: "2026-11-08T21:10:00.000Z",
          revision: 1,
          customerPhone: "+56 9 0000 0000",
          notes: "Celebramos un cumpleaños.",
          assignedTableIds: [],
          proposedDate: null,
          proposedTime: null,
          proposedZone: null,
          updatedAt: "2026-11-08T21:10:00.000Z",
          tableLabel: null,
          internalNotes: "",
          exceptionReason: null,
          events: [{ action: "received", fromStatus: null, toStatus: "pending", actorUid: null, at: "2026-11-08T21:10:00.000Z", reason: null }],
          tracking: { state: "active", expiresOn: "2026-11-14" },
          marketingConsent: true,
        }}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <ReservationSuccess
          receipt={{ referenceCode: "PIU-1234", status: "pending", date: "2026-11-13", preferredTime: "20:00", partySize: 4, preferredZone: "terrace" }}
          trackingToken={sampleToken}
          whatsappHref="https://wa.me/56928873619"
        />
        {cardStatuses.map((status) => (
          <ReservationStatusCard
            key={status}
            status={sampleStatus(status)}
            checkedAt="20:15"
            refreshing={false}
            refreshError=""
            onRefresh={() => undefined}
          />
        ))}
      </div>
      <div className="max-w-sm">
        <ReservationCodeForm onCode={() => undefined} />
      </div>
    </div>
  )
}

export { ReservationScreensPreview }
