import type { Metadata } from "next"
import { connection } from "next/server"
import { Suspense } from "react"

import { CasaClosed } from "@/components/casa/casa-closed"
import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { CasaReservationForm } from "@/components/features/casa/reservations/casa-reservation-form"
import { CasaReservationHeader } from "@/components/features/casa/reservations/casa-reservation-header"
import { FloatingWhatsApp } from "@/components/features/layout/floating-whatsapp"
import { Container } from "@/components/ui/layout"
import { casaPublicSiteEnabled } from "@/lib/casa/preview"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"

import "../../reservas/reservas.css"

const publicSite = casaPublicSiteEnabled()

export const metadata: Metadata = publicSite
  ? {
      title: "Reservas · Casa PIÙ",
      description: "Pide tu visita en Casa PIÙ. Revisamos cada solicitud antes de confirmarla.",
      alternates: { canonical: "/casa/reservas" },
      robots: { index: true, follow: true },
      openGraph: {
        url: "/casa/reservas",
        title: "Reservas · Casa PIÙ",
        description: "Elige cuándo quieres venir y nosotros revisaremos tu solicitud.",
        locale: "es_CL",
        type: "website",
      },
    }
  : {
      title: "Reservas · Casa PIÙ",
      robots: { index: false, follow: false },
    }

async function CasaReservationAvailability() {
  await connection()
  return <CasaReservationForm receptionEnabled={casaReservationWritesEnabled()} />
}

function ReservationFormFallback() {
  return (
    <section
      aria-busy="true"
      aria-label="Cargando el formulario de reservas"
      className="min-h-[32.5rem] rounded-3xl border border-olive-line bg-surface-raised px-5 py-8 shadow-lift"
    >
      <p className="text-base text-olive-muted">Preparando tu reserva…</p>
    </section>
  )
}

export default function CasaReservasPage() {
  if (!casaReservationWritesEnabled()) {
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

  return (
    <div data-reservation-page="" className="bg-cream">
      <CasaHeader page="reservas" />
      <CasaVisitMeter surface="casa-reservas" />
      <FloatingWhatsApp />
      <div className="overflow-x-clip">
        <main className="pt-[calc(env(safe-area-inset-top)+4.5rem)] pb-10 md:pb-16">
          <Container className="reservation-layout grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(20rem,36rem)] lg:items-start lg:justify-center lg:gap-16 lg:py-6">
            <CasaReservationHeader />
            <Suspense fallback={<ReservationFormFallback />}>
              <CasaReservationAvailability />
            </Suspense>
          </Container>
        </main>
        <CasaFooter />
      </div>
    </div>
  )
}