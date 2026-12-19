import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { renderCasaReservationMail } from "@/lib/casa/mail/render"
import { casaPublicProfile } from "@/lib/casa/public"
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
    cancelled: renderReservationMail({ ...restaurantSample, kind: "cancelled", tableLabel: null, trackingUrl: restaurantTracking }),
  }
  const casaTrackingOpen = `${origin}/casa/reservas/estado#vista-previa-local-no-es-una-reserva-real-00`
  const casaProfile = casaPublicProfile()
  const casaPhone = casaProfile.whatsappPhone ?? "56927214013"
  const casa = {
    received: renderCasaReservationMail({
      ...casaSample,
      kind: "received",
      trackingUrl: casaTrackingOpen,
      whatsappUrl: casaProfile.whatsappHref,
    }),
    confirmed: renderCasaReservationMail({
      ...casaSample,
      kind: "confirmed",
      trackingUrl: casaTrackingOpen,
      whatsappUrl: whatsappChat(casaPhone, `Hola, voy con atraso en mi reserva ${casaSample.referenceCode}.`),
    }),
    rejected: renderCasaReservationMail({
      ...casaSample,
      kind: "rejected",
      trackingUrl: casaTrackingOpen,
      whatsappUrl: whatsappChat(casaPhone, `Hola, consulto por mi solicitud ${casaSample.referenceCode}.`),
    }),
    cancelled: renderCasaReservationMail({
      ...casaSample,
      kind: "cancelled",
      trackingUrl: casaTrackingOpen,
      whatsappUrl: casaProfile.whatsappHref,
    }),
  }
  return <MailPreview restaurant={restaurant} casa={casa} />
}