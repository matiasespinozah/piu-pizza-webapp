import { renderCasaReservationMail, type CasaReservationMailKind } from "@/lib/casa/mail/render"
import { casaPublicProfile } from "@/lib/casa/public"
import { siteUrl, whatsappChat } from "@/lib/site"

const casaMessageKinds = ["received", "confirmed", "rejected", "cancelled", "proposal", "reminder", "invitation"] as const

type CasaMessageKind = (typeof casaMessageKinds)[number]

type CasaMessageInput = {
  kind: CasaMessageKind
  customerName: string
  referenceCode: string
  date: string
  time: string
  partySize: number
  zoneName: string
  email: string
  token?: string
}

const publicOrigin = siteUrl.replace(/\/$/, "")

function casaWhatsappUrl(kind: CasaMessageKind, referenceCode: string, phone: string | null, fallbackHref: string) {
  if (kind === "rejected" && phone) return whatsappChat(phone, `Hola, consulto por mi solicitud ${referenceCode}.`)
  if ((kind === "confirmed" || kind === "reminder") && phone) {
    return whatsappChat(phone, `Hola, voy con atraso en mi reserva ${referenceCode}.`)
  }
  return fallbackHref
}

function casaMessage(input: CasaMessageInput) {
  const profile = casaPublicProfile()
  if (input.kind === "invitation") {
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
      venue: profile.name,
      phone: profile.whatsappPhone,
      manual: false as const,
    }
  }
  const mailKind = input.kind as CasaReservationMailKind
  const trackingUrl = `${publicOrigin}/casa/reservas/estado`
  const rendered = renderCasaReservationMail({
    kind: mailKind,
    venueName: profile.name,
    customerName: input.customerName,
    referenceCode: input.referenceCode,
    date: input.date,
    time: input.time,
    partySize: input.partySize,
    zoneName: input.zoneName,
    trackingUrl,
    whatsappUrl: casaWhatsappUrl(input.kind, input.referenceCode, profile.whatsappPhone, profile.whatsappHref),
    siteUrl: `${publicOrigin}/casa`,
    logoUrl: `${publicOrigin}/logos/logopiu.png`,
  })
  return {
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    venue: profile.name,
    phone: profile.whatsappPhone,
    manual: false as const,
  }
}

export { casaMessage, casaMessageKinds }
export type { CasaMessageKind, CasaMessageInput }