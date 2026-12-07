import type { Metadata } from "next"

import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { CasaReservationForm } from "@/components/features/casa/reservations/casa-reservation-form"
import { CasaClosed } from "@/components/casa/casa-closed"
import { CasaFooter } from "@/components/casa/casa-footer"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"

export const metadata: Metadata = {
  title: "Reservas · Casa PIÙ",
  robots: { index: false, follow: false },
}

export default function CasaReservasPage() {
  if (casaReservationWritesEnabled()) {
    return (
      <>
        <CasaVisitMeter surface="casa-reservas" />
        <CasaReservationForm receptionEnabled />
        <CasaFooter />
      </>
    )
  }
  return (
    <>
      <CasaClosed
        page="reservas"
        title="Casa PIÙ no toma reservas en línea."
        body="El formulario de reservas solo está disponible para el propietario en entornos de prueba con el interruptor de escrituras Casa activado."
      />
      <CasaFooter />
    </>
  )
}