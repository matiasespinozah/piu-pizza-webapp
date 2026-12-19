"use client"

import { ReservationStatus } from "@/components/features/reservations/reservation-status"
import { casaPublicProfile } from "@/lib/casa/public"

/** Seguimiento Casa: misma UX que Restaurant, API y rutas propias. */
function CasaReservationStatus() {
  const profile = casaPublicProfile()
  return (
    <ReservationStatus
      apiPath="/api/casa/reservations/status"
      cancelPath="/api/casa/reservations/cancel"
      storageKey="piu.casa.reservation.tracking"
      hideZone
      brandLabel="Casa PIÙ"
      codePrefix="CASA-"
      menuHref="/casa/carta"
      reserveHref="/casa/reservas"
      directionsHref={profile.directionsUrl}
      statusWhatsappHref={`https://wa.me/56927214013?text=${encodeURIComponent("Hola, quiero consultar mi reserva en Casa PIÙ.")}`}
    />
  )
}

export { CasaReservationStatus }
