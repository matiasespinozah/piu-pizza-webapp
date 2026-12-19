import test from "node:test"
import assert from "node:assert/strict"

import { renderCasaReservationMail } from "@/lib/casa/mail/render"
import { whatsappChat } from "@/lib/site"

const base = {
  venueName: "Casa Più",
  customerName: "Ana Soto",
  referenceCode: "CASA-9001",
  date: "2026-11-27",
  time: "21:30",
  partySize: 2,
  zoneName: "Sala",
  trackingUrl: "https://piupizzas.cl/casa/reservas/estado",
  siteUrl: "https://piupizzas.cl/casa",
  logoUrl: "https://piupizzas.cl/logos/logopiu.png",
}

test("Casa confirma con política de 15 minutos y marca del local", () => {
  const rendered = renderCasaReservationMail({
    ...base,
    kind: "confirmed",
    whatsappUrl: whatsappChat("56927214013", "Hola"),
  })
  assert.match(rendered.html, /Casa Più/)
  assert.match(rendered.html, /15 minutos/)
  assert.match(rendered.html, /#9A3F31/)
  assert.match(rendered.text, /15 minutos/)
})

test("Casa recordatorio mantiene seguimiento Casa y WhatsApp de atraso", () => {
  const wa = whatsappChat("56927214013", "Hola, voy con atraso en mi reserva CASA-9001.")
  const rendered = renderCasaReservationMail({
    ...base,
    kind: "reminder",
    whatsappUrl: wa,
  })
  assert.match(rendered.subject, /Recordatorio/)
  assert.match(rendered.html, /piupizzas\.cl\/casa\/reservas\/estado/)
  assert.match(rendered.html, /56927214013/)
  assert.equal(rendered.html.includes("56928873619"), false)
  assert.match(rendered.html, /21:30/)
})

test("Casa pide y confirma ofrecen cancelar desde el seguimiento", () => {
  const received = renderCasaReservationMail({ ...base, kind: "received", whatsappUrl: whatsappChat("56927214013", "Hola") })
  const confirmed = renderCasaReservationMail({ ...base, kind: "confirmed", whatsappUrl: whatsappChat("56927214013", "Hola") })
  const cancelled = renderCasaReservationMail({ ...base, kind: "cancelled", whatsappUrl: whatsappChat("56927214013", "Hola") })
  assert.match(received.html, /¿Quieres cancelar tu reserva\?/)
  assert.match(confirmed.html, /Cancelar mi reserva/)
  assert.match(cancelled.subject, /cancelada/)
  assert.equal(cancelled.html.includes("¿Quieres cancelar tu reserva?"), false)
})

test("Casa rechaza con orden de llegada y enlace WhatsApp con código", () => {
  const wa = whatsappChat("56927214013", "Hola, consulto por mi solicitud CASA-9001.")
  const rendered = renderCasaReservationMail({
    ...base,
    kind: "rejected",
    whatsappUrl: wa,
  })
  assert.match(rendered.html, /No pudimos confirmar/)
  assert.match(rendered.html, /orden de llegada/)
  assert.ok(rendered.html.indexOf("orden de llegada") < rendered.html.indexOf("Tu código de seguimiento"))
  assert.match(rendered.html, /CASA-9001/)
  assert.match(rendered.html, new RegExp(wa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
})