import type { Metadata } from "next"

import { CasaReservationStatusLive } from "@/components/casa/casa-reservation-status-live"
import { CasaClosed } from "@/components/casa/casa-closed"
import { CasaFooter } from "@/components/casa/casa-footer"
import { casaReservationEmulatorEnabled } from "@/lib/casa/reservation-preview"

export const metadata: Metadata = {
  title: "Estado de la reserva · Casa PIÙ",
  robots: { index: false, follow: false },
}

export default function CasaReservationStatusPage() {
  if (casaReservationEmulatorEnabled()) {
    return (
      <>
        <CasaReservationStatusLive />
        <CasaFooter />
      </>
    )
  }
  return (
    <CasaClosed
      page="reservas"
      title="El seguimiento de prueba no está publicado."
      body="Un código CASA- no consulta datos personales desde el sitio. El token real vive en el emulador y no abre /reservas/estado."
    />
  )
}
