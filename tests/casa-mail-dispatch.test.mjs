import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import {
  casaMailActivationSince,
  casaMailDeliveryMode,
  casaReservationMailDocumentId,
  placeCasaInvitationMail,
  placeCasaReservationMail,
  recoverable,
  recoverCasaReservationMail,
} from "@/lib/casa/mail/dispatch"
import { CasaMailDeliveryError } from "@/lib/casa/mail/resend"
import { whatsappChat } from "@/lib/site"

const links = {
  origin: "https://piupizzas.cl",
  siteUrl: "https://piupizzas.cl/casa",
  logoUrl: "https://piupizzas.cl/logos/logopiu.png",
  trackingUrl: "https://piupizzas.cl/casa/reservas/estado",
}

function memory() {
  const docs = new Map()
  return {
    docs,
    async read(id) {
      return docs.has(id) ? structuredClone(docs.get(id)) : null
    },
    async insert(id, job) {
      if (docs.has(id)) return false
      docs.set(id, structuredClone(job))
      return true
    },
    async commit(id, change) {
      const current = docs.has(id) ? structuredClone(docs.get(id)) : null
      const next = change(current)
      if (!next) return current
      docs.set(id, structuredClone(next))
      return structuredClone(next)
    },
    async listDue(now, limit) {
      const items = []
      for (const [id, job] of docs) {
        if (!recoverable(job, now)) continue
        items.push({ id, job: structuredClone(job) })
        if (items.length >= limit) break
      }
      return items
    },
  }
}

function snap(overrides = {}) {
  return {
    saved: true,
    reservationId: "res-casa-1",
    kind: "received",
    revision: 2,
    status: "pending",
    email: "ana@example.test",
    customerName: "Ana Casa",
    referenceCode: "CASA-4821",
    date: "2026-11-27",
    time: "21:30",
    partySize: 2,
    zoneName: "Sala",
    trackingToken: null,
    ...overrides,
  }
}

function senderOf(failTimes = 0) {
  const messages = []
  let failures = 0
  return {
    messages,
    async send(message) {
      if (failures < failTimes) {
        failures += 1
        throw new CasaMailDeliveryError(false)
      }
      messages.push(message)
      return { id: `resend-${messages.length}` }
    },
  }
}

async function place(store, current, transport, mode, clock = {}) {
  return placeCasaReservationMail(store, current, transport, mode, links, clock)
}

test("el emulador nunca queda en modo ready aunque el interruptor esté en on", () => {
  assert.equal(
    casaMailDeliveryMode({ PIU_CASA_RESERVATION_EMAILS: "on", RESEND_API_KEY: "x", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" }),
    "emulator_blocked",
  )
  assert.equal(casaMailDeliveryMode({ PIU_CASA_RESERVATION_EMAILS: "on", RESEND_API_KEY: "x" }), "off")
  assert.equal(
    casaMailDeliveryMode({ PIU_CASA_PRODUCTION: "on", PIU_CASA_RESERVATION_EMAILS: "on", RESEND_API_KEY: "x" }),
    "ready",
  )
  assert.equal(casaMailDeliveryMode({}), "off")
})

test("cada evento usa revision y no duplica el mismo envío", async () => {
  const store = memory()
  const sent = senderOf()
  const held = await place(store, snap(), sent.send, "off")
  assert.equal(held.outcome, "held")
  assert.equal(sent.messages.length, 0)
  const ready = await place(store, snap({ kind: "confirmed", status: "confirmed" }), sent.send, "ready")
  assert.equal(ready.outcome, "sent")
  const id = casaReservationMailDocumentId("res-casa-1", "confirmed", 2)
  assert.equal(store.docs.get(id).status, "sent")
  const dup = await place(store, snap({ kind: "confirmed", status: "confirmed" }), sent.send, "ready")
  assert.equal(dup.outcome, "duplicate")
  assert.equal(sent.messages.length, 1)
  const nextRev = await place(store, snap({ kind: "confirmed", status: "confirmed", revision: 3 }), sent.send, "ready")
  assert.equal(nextRev.outcome, "sent")
  assert.equal(sent.messages.length, 2)
})

test("confirmar supersede received en cola y los enlaces son de Casa", async () => {
  const store = memory()
  const sent = senderOf()
  await place(store, snap(), null, "off")
  await place(store, snap({ kind: "confirmed", status: "confirmed" }), sent.send, "ready")
  const receivedId = casaReservationMailDocumentId("res-casa-1", "received", 2)
  assert.equal(store.docs.get(receivedId).status, "skipped")
  assert.match(sent.messages[0].html, /\/casa\/reservas\/estado/)
  assert.match(sent.messages[0].html, /CASA-4821/)
  assert.equal(sent.messages[0].html.includes("56928873619"), false)
  const wa = whatsappChat("56927214013", "Hola")
  assert.match(sent.messages[0].html, /wa\.me\/56927214013/)
  void wa
})

test("tareas anteriores a la fecha de activación quedan skipped en barrido", async () => {
  const store = memory()
  const sent = senderOf()
  const since = "2026-06-01T00:00:00.000Z"
  await place(store, snap(), sent.send, "off", { now: new Date("2026-01-01T00:00:00Z") })
  const recovered = await recoverCasaReservationMail(
    store,
    async (id) => (id === casaReservationMailDocumentId("res-casa-1", "received", 2) ? snap() : null),
    sent.send,
    "ready",
    links,
    { now: new Date("2026-11-01T00:00:00Z"), since },
  )
  assert.equal(recovered.sent, 0)
  assert.equal(store.docs.get(casaReservationMailDocumentId("res-casa-1", "received", 2)).status, "skipped")
  assert.equal(store.docs.get(casaReservationMailDocumentId("res-casa-1", "received", 2)).reason, "before_activation")
})

test("invitaciones de personal usan documento aparte de las reservas", async () => {
  const store = memory()
  const sent = senderOf()
  const invite = await placeCasaInvitationMail(
    store,
    { kind: "invitation", email: "equipo@example.test", customerName: "equipo@example.test", token: "a".repeat(64) },
    sent.send,
    "ready",
    links,
  )
  assert.equal(invite.outcome, "sent")
  const keys = [...store.docs.keys()]
  assert.equal(keys.some((id) => id.startsWith("invitation_")), true)
  assert.equal(keys.some((id) => id.includes("_received_")), false)
})

test("Casa pone el secreto en el enlace y el correo cancelado no invita a cancelar", async () => {
  const store = memory()
  const sent = senderOf()
  const token = "b".repeat(43)
  await place(store, snap({ revision: 1 }), null, "off")
  const receivedId = casaReservationMailDocumentId("res-casa-1", "received", 1)
  assert.equal(store.docs.get(receivedId).status, "queued")
  const cancelled = await place(
    store,
    snap({ kind: "cancelled", status: "cancelled", revision: 3, trackingToken: token }),
    sent.send,
    "ready",
  )
  assert.equal(cancelled.outcome, "sent")
  assert.equal(store.docs.get(receivedId).status, "skipped")
  assert.match(sent.messages[0].subject, /cancelada/)
  assert.match(sent.messages[0].html, new RegExp(`/casa/reservas/estado#${token}`))
  assert.equal(sent.messages[0].html.includes("¿Quieres cancelar tu reserva?"), false)
  const pending = await place(memory(), snap({ kind: "cancelled", status: "pending", revision: 3 }), senderOf().send, "ready")
  assert.equal(pending.outcome, "skipped")
  assert.equal(pending.reason, "not_cancelled")
})

test("Restaurant no cambia en este hito", () => {
  const service = readFileSync(new URL("../src/server/reservations/service.ts", import.meta.url), "utf8")
  assert.equal(service.includes("enqueueCasaReservationMail"), false)
  const mail = readFileSync(new URL("../src/server/reservations/mail.ts", import.meta.url), "utf8")
  assert.equal(mail.includes("casa-piu"), false)
  assert.equal(casaMailActivationSince({ PIU_CASA_RESERVATION_EMAILS_SINCE: "no" }), null)
})