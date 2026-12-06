import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { renderCasaReservationMail } from "@/lib/casa/mail/render"
import { renderReservationMail } from "@/lib/reservations/mail/render"
import { restaurantReservationWhatsapp, whatsappChat, whatsappHref } from "@/lib/site"

import { MailPreview } from "./preview"

export const metadata: Metadata = {
  title: "Vista previa de correos",
  robots: { index: false, follow: false },
}

const origin = "https://piupizzas.cl"

const restaurantSample = {
  customerName: "Ana Soto",
  referenceCode: "PIU-4821",
  date: "2026-11-27",
  time: "21:30",
  partySize: 4,
  zone: "terrace" as const,
  whatsappUrl: whatsappHref,
  siteUrl: origin,
  logoUrl: `${origin}/logos/logopiu.png`,
}

const casaSample = {
  venueName: "Casa Più",
  customerName: "Ana Soto",
  referenceCode: "CASA-4821",
  date: "2026-11-27",
  time: "21:30",
  partySize: 4,
  zoneName: "Sala principal",
  siteUrl: `${origin}/casa`,
  logoUrl: `${origin}/logos/logopiu.png`,
}

export default function MailPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound()
  const restaurantTracking = `${origin}/reservas/estado#vista-previa-local-no-es-una-reserva-real-00`
  const casaTracking = `${origin}/casa/reservas/estado`
  const restaurant = {
    received: renderReservationMail({ ...restaurantSample, kind: "received", tableLabel: null, trackingUrl: restaurantTracking }),
    confirmed: renderReservationMail({ ...restaurantSample, kind: "confirmed", tableLabel: "Terraza 4", trackingUrl: restaurantTracking }),
    rejected: renderReservationMail({
      ...restaurantSample,
      kind: "rejected",
      tableLabel: null,
      trackingUrl: restaurantTracking,
      whatsappUrl: restaurantReservationWhatsapp(restaurantSample.referenceCode, "followup"),
    }),
  }
  const casa = {
    received: renderCasaReservationMail({ ...casaSample, kind: "received", trackingUrl: casaTracking, whatsappUrl: whatsappHref }),
    confirmed: renderCasaReservationMail({ ...casaSample, kind: "confirmed", trackingUrl: casaTracking, whatsappUrl: whatsappHref }),
    rejected: renderCasaReservationMail({
      ...casaSample,
      kind: "rejected",
      trackingUrl: casaTracking,
      whatsappUrl: whatsappChat("56927214013", `Hola, consulto por mi solicitud ${casaSample.referenceCode}.`),
    }),
  }
  return <MailPreview restaurant={restaurant} casa={casa} />
}