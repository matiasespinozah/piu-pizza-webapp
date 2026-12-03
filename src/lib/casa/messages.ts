import { casaPublicProfile } from "@/lib/casa/public"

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

function casaMessage(input: CasaMessageInput) {
  const profile = casaPublicProfile()
  const visit = `${input.date} ${input.time} · ${input.partySize} personas · ${input.zoneName}`.trim()
  const place = `${profile.name}. ${profile.street}, ${profile.locality}.`
  const contact = `WhatsApp de ${profile.name}: ${profile.whatsappPhone}.`
  const tracking = "Seguimiento: /casa/reservas/estado"
  const titles: Record<CasaMessageKind, string> = {
    received: `Recibimos tu solicitud en ${profile.name}`,
    confirmed: `Tu reserva en ${profile.name} está confirmada`,
    rejected: `No pudimos confirmar tu reserva en ${profile.name}`,
    cancelled: `Tu reserva en ${profile.name} fue cancelada`,
    proposal: `${profile.name} te propone otro horario`,
    reminder: `Recordatorio de tu reserva en ${profile.name}`,
    invitation: `Invitación al equipo de ${profile.name}`,
  }
  const text = [
    titles[input.kind],
    input.customerName,
    input.referenceCode,
    visit,
    place,
    contact,
    tracking,
    input.token ? `Ingreso: /casa-admin/login\nToken: ${input.token}` : "",
  ]
    .filter(Boolean)
    .join("\n")
  return {
    subject: titles[input.kind],
    text,
    venue: profile.name,
    phone: profile.whatsappPhone,
    manual: false as const,
  }
}

export { casaMessage, casaMessageKinds }
export type { CasaMessageKind, CasaMessageInput }
