import type { CasaMessageKind } from "@/lib/casa/messages"
import { reservationArrivalGraceMinutes } from "@/lib/reservations/arrival-grace"
import { formatVisitDate } from "@/lib/reservations/schedule"

type CasaReservationMailKind = Extract<CasaMessageKind, "received" | "confirmed" | "rejected" | "cancelled" | "proposal" | "reminder">

type CasaReservationMailContent = {
  kind: CasaReservationMailKind
  venueName: string
  customerName: string
  referenceCode: string
  date: string
  time: string
  partySize: number
  zoneName: string
  trackingUrl: string
  whatsappUrl: string
  siteUrl: string
  logoUrl: string
}

const olive = "#2B341F"
const cream = "#F7F6F0"
const page = "#E8E9D9"
const terracotta = "#9C422F"
const codeBed = "#F3EBDD"
const line = "#E4E0D4"
const sage = "#E6EDD8"
const muted = "#5C6550"
const closed = "#9A3F31"
const closedSoft = "#F0D9D1"

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function partyLabel(partySize: number) {
  return partySize === 1 ? "1 persona" : `${partySize} personas`
}

function mailSubject(kind: CasaReservationMailKind, venueName: string) {
  if (kind === "confirmed") return `${venueName} | ¡Tu reserva está confirmada!`
  if (kind === "rejected") return `${venueName} | No pudimos confirmar tu reserva`
  if (kind === "cancelled") return `${venueName} | Tu reserva fue cancelada`
  if (kind === "proposal") return `${venueName} | Te proponemos otro horario`
  if (kind === "reminder") return `${venueName} | Recordatorio de tu reserva`
  return `${venueName} | Recibimos tu solicitud de reserva`
}

function detailRow(label: string, value: string) {
  return `<tr>
    <td style="padding:10px 16px;border-bottom:1px solid ${line};font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:20px;color:${muted};width:38%;">${escapeHtml(label)}</td>
    <td style="padding:10px 16px;border-bottom:1px solid ${line};font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:20px;color:${olive};font-weight:600;">${escapeHtml(value)}</td>
  </tr>`
}

function alertBlock(title: string, bodyHtml: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${closedSoft};border-radius:18px;border:1px solid ${closed};">
<tr><td style="padding:16px 18px 6px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:${closed};text-align:center;">${escapeHtml(title)}</td></tr>
<tr><td style="padding:0 18px 16px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:21px;color:${olive};text-align:center;">${bodyHtml}</td></tr>
</table>`
}

function graceAlertHtml() {
  const minutes = String(reservationArrivalGraceMinutes)
  return alertBlock(
    "Importante: puntualidad",
    `Tu mesa quedará reservada hasta <strong style="color:${closed};">${escapeHtml(minutes)} minutos</strong> después de la hora acordada. Pasado ese tiempo, si no te has presentado, la mesa se liberará para otros clientes. Si vienes con atraso, <strong>avísanos por WhatsApp</strong> para ver si aún podemos recibirte.`,
  )
}

function graceAlertText() {
  return `Importante: puntualidad. Tu mesa quedará reservada hasta ${reservationArrivalGraceMinutes} minutos después de la hora acordada. Pasado ese tiempo, si no te has presentado, la mesa se liberará para otros clientes. Si vienes con atraso, avísanos por WhatsApp para ver si aún podemos recibirte.`
}

const walkInCopy =
  "Aun así, puedes acercarte al local: muchas veces hay mesas por orden de llegada. Te sugerimos venir con anticipación, especialmente en horarios concurridos."

function walkInBlockHtml() {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${sage};border-radius:18px;border:1px solid ${olive};">
<tr><td style="padding:14px 18px 4px;font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:17px;line-height:24px;color:${olive};text-align:center;font-weight:normal;">¡Igual puedes visitarnos!</td></tr>
<tr><td style="padding:0 18px 16px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:21px;color:${olive};text-align:center;">Aun así, puedes <strong>acercarte al local</strong>: muchas veces hay mesas por <strong>orden de llegada</strong>. Te sugerimos venir con anticipación, especialmente en horarios concurridos.</td></tr>
</table>`
}

function cancelInviteHtml(trackingUrl: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${cream};border-radius:18px;border:1px solid ${closed};">
<tr><td style="padding:16px 18px 6px;font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:18px;line-height:24px;color:${olive};text-align:center;">¿Quieres cancelar tu reserva?</td></tr>
<tr><td style="padding:0 18px 12px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:21px;color:${olive};text-align:center;">Si ya no puedes venir, ábrela con tu código y cancélala desde el estado de tu reserva.</td></tr>
<tr><td style="padding:0 18px 16px;" align="center">
<a href="${escapeHtml(trackingUrl)}" style="display:inline-block;background:${cream};color:${closed};font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:20px;font-weight:700;text-decoration:none;border-radius:999px;padding:12px 18px;border:1px solid ${closed};">Cancelar mi reserva</a>
</td></tr>
</table>`
}

function statusFor(kind: CasaReservationMailKind) {
  if (kind === "confirmed" || kind === "reminder") return { label: kind === "reminder" ? "Confirmada" : "Confirmada", bg: sage, color: olive }
  if (kind === "rejected") return { label: "Rechazada", bg: closedSoft, color: closed }
  if (kind === "cancelled") return { label: "Cancelada", bg: closedSoft, color: closed }
  if (kind === "proposal") return { label: "Cambio propuesto", bg: "#F6E4DA", color: terracotta }
  return { label: "Pendiente de confirmación", bg: "#F6E4DA", color: terracotta }
}

function renderCasaReservationMail(content: CasaReservationMailContent) {
  const kind = content.kind
  const venue = content.venueName.trim()
  const confirmed = kind === "confirmed" || kind === "reminder"
  const rejected = kind === "rejected"
  const subject = mailSubject(kind, venue)
  const title =
    kind === "confirmed"
      ? "¡Tu reserva está confirmada!"
      : kind === "rejected"
        ? "Lamentablemente no pudimos confirmar tu reserva"
        : kind === "cancelled"
          ? "Tu reserva fue cancelada"
          : kind === "proposal"
            ? "Te proponemos otro horario"
            : kind === "reminder"
              ? "Te esperamos hoy"
              : "Recibimos tu solicitud de reserva"
  const button = confirmed ? "Ver mi reserva confirmada" : "Ver estado de mi reserva"
  const { label: status, bg: statusBg, color: statusColor } = statusFor(kind)
  const visit = formatVisitDate(content.date)
  const hour = `${content.time} hrs`
  const name = content.customerName.trim()
  const zone = content.zoneName.trim() || "—"
  const intro =
    kind === "confirmed"
      ? `Hola, ${name}.\n\n¡Tenemos todo listo para recibirte en ${venue}!\n\nTu solicitud fue confirmada por nuestro equipo. Te esperamos en la fecha y horario indicados.`
      : kind === "rejected"
        ? `Hola, ${name}.\n\nRevisamos tu solicitud para el ${visit} a las ${hour} y, por falta de cupo en reservas para ese día y horario, no pudimos confirmarla.`
        : kind === "cancelled"
          ? `Hola, ${name}.\n\nTu reserva en ${venue} fue cancelada. Si no pediste este cambio, escríbenos por WhatsApp.`
          : kind === "proposal"
            ? `Hola, ${name}.\n\n${venue} tiene una propuesta de cambio para tu solicitud. Revisa el estado en el sitio y confirma si te acomoda.`
            : kind === "reminder"
              ? `Hola, ${name}.\n\nRecordatorio: hoy te esperamos en ${venue} a la hora indicada.`
              : `Hola, ${name}.\n\nGracias por elegir ${venue}. Hemos recibido tu solicitud y nuestro equipo la revisará para confirmar la disponibilidad.`
  const closing =
    kind === "confirmed"
      ? `¡Te esperamos en ${venue}!`
      : kind === "rejected"
        ? `Gracias por pensar en ${venue}. Si tienes dudas, escríbenos por WhatsApp con tu código de reserva.`
        : kind === "reminder"
          ? "Si necesitas avisar un retraso, escríbenos por WhatsApp."
          : kind === "received"
            ? "Te avisaremos por correo cuando nuestro equipo confirme tu reserva."
            : "Cualquier duda, estamos a un mensaje de distancia."
  const follow = confirmed
    ? "Puedes consultar tu reserva en cualquier momento desde nuestra página web."
    : rejected
      ? "Tu código de seguimiento sigue disponible si quieres revisar el estado en el sitio."
      : "Puedes consultar el estado de tu solicitud en cualquier momento desde nuestra página web."
  const rows = [
    detailRow("Nombre", name),
    detailRow("Fecha", visit),
    detailRow("Hora", hour),
    detailRow("Personas", partyLabel(content.partySize)),
    detailRow("Espacio", zone),
    detailRow("Estado", status),
  ].join("")
  const earlyBlocks = rejected ? `<tr><td style="padding:18px 32px 0;">${walkInBlockHtml()}</td></tr>` : ""
  const extraBlocks = kind === "confirmed" ? `<tr><td style="padding:22px 32px 0;">${graceAlertHtml()}</td></tr>` : ""
  const cancelInvite = kind === "received" || kind === "confirmed" ? `<tr><td style="padding:22px 32px 0;">${cancelInviteHtml(content.trackingUrl)}</td></tr>` : ""
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(`${title} ${content.referenceCode}`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${page};margin:0;padding:0;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${cream};border-radius:28px;overflow:hidden;">
<tr><td style="padding:28px 28px 8px;text-align:center;">
<img src="${escapeHtml(content.logoUrl)}" width="168" alt="${escapeHtml(venue)}" style="display:block;margin:0 auto;border:0;width:168px;max-width:70%;height:auto;">
</td></tr>
<tr><td style="padding:12px 32px 0;font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:30px;line-height:36px;color:${olive};text-align:center;font-weight:normal;">${escapeHtml(title)}</td></tr>
<tr><td style="padding:8px 32px 0;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:20px;color:${muted};text-align:center;font-weight:600;">${escapeHtml(venue)}</td></tr>
<tr><td style="padding:16px 32px 0;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:24px;color:${olive};text-align:center;">${escapeHtml(intro).replaceAll("\n", "<br>")}</td></tr>
${earlyBlocks}
<tr><td align="center" style="padding:18px 32px 0;">
<span style="display:inline-block;background:${statusBg};color:${statusColor};font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:13px;line-height:18px;font-weight:700;letter-spacing:0.02em;border-radius:999px;padding:8px 14px;">Estado: ${escapeHtml(status)}</span>
</td></tr>
<tr><td style="padding:22px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${codeBed};border-radius:18px;">
<tr><td style="padding:18px 16px 4px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:13px;line-height:18px;letter-spacing:0.04em;color:${muted};text-align:center;">Tu código de seguimiento</td></tr>
<tr><td style="padding:0 16px 18px;font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:36px;line-height:42px;color:${terracotta};text-align:center;font-weight:bold;">${escapeHtml(content.referenceCode)}</td></tr>
</table>
</td></tr>
<tr><td style="padding:22px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${line};border-radius:18px;overflow:hidden;">
<tr><td colspan="2" style="background:${olive};color:${cream};font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:18px;line-height:24px;padding:14px 16px;">Detalles de tu reserva</td></tr>
${rows}
</table>
</td></tr>
${extraBlocks}
<tr><td style="padding:22px 32px 0;">
<a href="${escapeHtml(content.trackingUrl)}" style="display:block;background:${terracotta};color:${cream};font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:22px;font-weight:700;text-align:center;text-decoration:none;border-radius:999px;padding:16px 18px;">${escapeHtml(button)}</a>
</td></tr>
<tr><td style="padding:12px 36px 0;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:13px;line-height:20px;color:${muted};text-align:center;">${escapeHtml(follow)}</td></tr>
<tr><td style="padding:18px 36px 0;font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:16px;line-height:24px;color:${olive};text-align:center;">${escapeHtml(closing)}</td></tr>
${cancelInvite}
<tr><td style="padding:22px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${sage};border-radius:18px;">
<tr><td style="padding:16px 16px 4px;font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:18px;line-height:24px;color:${olive};text-align:center;">¿Dudas o consultas?</td></tr>
<tr><td style="padding:0 20px 12px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;line-height:21px;color:${olive};text-align:center;">Si necesitas ayuda con tu reserva, nuestro equipo estará encantado de ayudarte.</td></tr>
<tr><td style="padding:0 20px 16px;" align="center">
<a href="${escapeHtml(content.whatsappUrl)}" style="display:inline-block;background:${cream};color:${olive};font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:20px;font-weight:700;text-decoration:none;border-radius:999px;padding:12px 18px;border:1px solid ${olive};">Contactar por WhatsApp</a>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:18px 32px 8px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:18px;color:${muted};text-align:center;">Este es un correo automático. Por favor, no respondas a este mensaje.</td></tr>
<tr><td style="padding:0 32px 6px;font-family:Georgia,'Palatino Linotype',Palatino,serif;font-size:16px;line-height:22px;color:${olive};text-align:center;">${escapeHtml(venue)}</td></tr>
<tr><td style="padding:0 32px 28px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:13px;line-height:18px;text-align:center;"><a href="${escapeHtml(content.siteUrl)}" style="color:${olive};text-decoration:underline;">${escapeHtml(content.siteUrl.replace(/^https?:\/\//, ""))}</a></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
  const text = [
    subject,
    "",
    intro,
    "",
    rejected ? walkInCopy : "",
    `Código: ${content.referenceCode}`,
    `Estado: ${status}`,
    `Fecha: ${visit}`,
    `Hora: ${hour}`,
    `Personas: ${partyLabel(content.partySize)}`,
    `Espacio: ${zone}`,
    "",
    kind === "confirmed" ? graceAlertText() : "",
    "",
    `${button}: ${content.trackingUrl}`,
    follow,
    "",
    closing,
    "",
    kind === "received" || kind === "confirmed"
      ? `¿Quieres cancelar tu reserva? Si ya no puedes venir, ábrela con tu código y cancélala desde el estado de tu reserva: ${content.trackingUrl}`
      : "",
    "",
    `WhatsApp: ${content.whatsappUrl}`,
    content.siteUrl,
  ]
    .filter((line) => line !== "")
    .join("\n")
  return { subject, html, text }
}

export { renderCasaReservationMail }
export type { CasaReservationMailContent, CasaReservationMailKind }