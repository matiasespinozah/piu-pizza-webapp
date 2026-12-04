import type { Metadata } from "next"

import { CasaReservationLive } from "@/components/casa/casa-reservation-live"
import { CasaReservationPreview } from "@/components/casa/casa-reservation-preview"
import { CasaClosed } from "@/components/casa/casa-closed"
import { CasaFooter } from "@/components/casa/casa-footer"
import { casaReservationEmulatorEnabled, casaReservationPreviewEnabled, casaReservationPreviewSlots } from "@/lib/casa/reservation-preview"

export const metadata: Metadata = {
  title: "Reservas · Casa PIÙ",
  robots: { index: false, follow: false },
}

export default function CasaReservasPage() {
  if (casaReservationEmulatorEnabled()) {
    return (
      <>
        <CasaReservationLive />
        <CasaFooter />
      </>
    )
  }
  if (!casaReservationPreviewEnabled()) {
    return (
      <CasaClosed
        page="reservas"
        title="Casa PIÙ no toma reservas en línea."
        body="No se puede crear, consultar ni reagendar una reserva desde aquí. El horario de visita y el WhatsApp están en el inicio. No se abre el formulario del restaurante."
      />
    )
  }
  return (
    <>
      <CasaReservationPreview slots={casaReservationPreviewSlots()} />
      <CasaFooter />
    </>
  )
}
