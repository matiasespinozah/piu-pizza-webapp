"use client"

import { ReservationStatus } from "@/components/features/reservations/reservation-status"

/** Seguimiento Casa: misma UX que Restaurant, API y rutas propias. */
function CasaReservationStatus() {
  return (
    <ReservationStatus
      apiPath="/api/casa/reservations/status"
      storageKey="piu.casa.reservation.tracking"
      hideZone
      brandLabel="Casa PIÙ"
      statusWhatsappHref={`https://wa.me/56927214013?text=${encodeURIComponent("Hola, quiero consultar mi reserva en Casa PIÙ.")}`}
    />
  )
}

export { CasaReservationStatus }