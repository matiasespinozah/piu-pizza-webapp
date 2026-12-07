import type { Metadata } from "next"

import { CasaReservationStatus } from "@/components/features/casa/reservations/casa-reservation-status"
import { CasaClosed } from "@/components/casa/casa-closed"
import { CasaFooter } from "@/components/casa/casa-footer"
import { casaReservationStatusEnabled } from "@/lib/casa/reservations/writes"

export const metadata: Metadata = {
  title: "Estado de la reserva · Casa PIÙ",
  robots: { index: false, follow: false },
}

export default function CasaReservationStatusPage() {
  if (casaReservationStatusEnabled()) {
    return (
      <>
        <CasaReservationStatus />
        <CasaFooter />
      </>
    )
  }
  return (
    <>
      <CasaClosed page="reservas" title="El seguimiento no está activo." body="Activa PIU_CASA_RESERVATION_STATUS en el emulador para consultar solicitudes Casa." />
      <CasaFooter />
    </>
  )
}