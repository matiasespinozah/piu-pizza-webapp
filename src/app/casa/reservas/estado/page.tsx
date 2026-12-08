import type { Metadata } from "next"

import { CasaClosed } from "@/components/casa/casa-closed"
import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CasaReservationStatus } from "@/components/features/casa/reservations/casa-reservation-status"
import { Container } from "@/components/ui/layout"
import { casaReservationStatusEnabled } from "@/lib/casa/reservations/writes"

import "../../../reservas/reservas.css"

export const metadata: Metadata = {
  title: "Estado de la reserva · Casa PIÙ",
  description: "Revisa el estado de tu solicitud en Casa PIÙ.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default function CasaReservationStatusPage() {
  if (!casaReservationStatusEnabled()) {
    return (
      <>
        <CasaClosed page="reservas" title="El seguimiento no está activo." body="Activa PIU_CASA_RESERVATION_STATUS en el emulador para consultar solicitudes Casa." />
        <CasaFooter />
      </>
    )
  }

  return (
    <div data-reservation-status="" className="overflow-x-clip bg-cream">
      <CasaHeader page="reservas" />
      <main className="pt-[calc(env(safe-area-inset-top)+4.5rem)] pb-16">
        <Container className="py-6 sm:py-10">
          <CasaReservationStatus />
        </Container>
      </main>
      <CasaFooter />
    </div>
  )
}