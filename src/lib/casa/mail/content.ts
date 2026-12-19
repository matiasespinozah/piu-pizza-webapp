import type { CasaMessageKind } from "@/lib/casa/messages"
import { renderCasaReservationMail, type CasaReservationMailKind } from "@/lib/casa/mail/render"
import type { CasaMailLinks } from "@/lib/casa/mail/types"
import { casaPublicProfile } from "@/lib/casa/public"
import { whatsappChat } from "@/lib/site"

const reservationKinds = ["received", "confirmed", "rejected", "cancelled", "proposal", "reminder"] as const

function isCasaReservationMailKind(kind: CasaMessageKind): kind is CasaReservationMailKind {
  return (reservationKinds as readonly string[]).includes(kind)
}

function casaWhatsappUrl(kind: CasaMessageKind, referenceCode: string, phone: string, fallbackHref: string) {
  if (kind === "rejected") return whatsappChat(phone, `Hola, consulto por mi solicitud ${referenceCode}.`)
  if (kind === "confirmed" || kind === "reminder") {
    return whatsappChat(phone, `Hola, voy con atraso en mi reserva ${referenceCode}.`)
  }
  return fallbackHref
}

function assertCasaMailOrigin(links: CasaMailLinks) {
  if (!links.siteUrl.includes("/casa")) throw new Error("casa-mail-links")
  if (!links.trackingUrl.includes("/casa/reservas/estado")) throw new Error("casa-tracking")
}

function renderCasaMailMessage(
  kind: CasaMessageKind,
  input: {
    customerName: string
    referenceCode: string
    date: string
    time: string
    partySize: number
    zoneName: string
    token?: string
    trackingToken?: string | null
  },
  links: CasaMailLinks,
) {
  assertCasaMailOrigin(links)
  if (kind === "invitation") {
    const profile = casaPublicProfile()
    const place = `${profile.name}. ${profile.street}, ${profile.locality}.`
    const text = [
      `Invitación al equipo de ${profile.name}`,
      input.customerName,
      place,
      "Ingreso: /casa-admin/login",
      input.token ? `Token: ${input.token}` : "",
    ]
      .filter(Boolean)
      .join("\n")
    return {
      subject: `Invitación al equipo de ${profile.name}`,
      text,
      html: null as string | null,
    }
  }
  if (!isCasaReservationMailKind(kind)) throw new Error(`kind-invalid:${kind}`)
  const profile = casaPublicProfile()
  const phone = profile.whatsappPhone ?? "56927214013"
  const rendered = renderCasaReservationMail({
    kind,
    venueName: profile.name,
    customerName: input.customerName,
    referenceCode: input.referenceCode,
    date: input.date,
    time: input.time,
    partySize: input.partySize,
    zoneName: input.zoneName,
    trackingUrl:
      input.trackingToken && /^[A-Za-z0-9_-]{43}$/.test(input.trackingToken)
        ? `${links.trackingUrl}#${input.trackingToken}`
        : links.trackingUrl,
    whatsappUrl: casaWhatsappUrl(kind, input.referenceCode, phone, profile.whatsappHref),
    siteUrl: links.siteUrl,
    logoUrl: links.logoUrl,
  })
  return { subject: rendered.subject, text: rendered.text, html: rendered.html }
}

export { isCasaReservationMailKind, renderCasaMailMessage, reservationKinds }