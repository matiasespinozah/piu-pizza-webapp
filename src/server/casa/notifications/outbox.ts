import "server-only"

import { createHash } from "node:crypto"

import { casaMessage, type CasaMessageKind } from "@/lib/casa/messages"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaPermission } from "@/server/casa/authorization/service"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { resolveCasaTransport, type CasaNotificationChannel } from "@/server/casa/notifications/adapters"
import { simulatedCasaTransport, type CasaTransport } from "@/server/casa/notifications/transport"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

const attemptsLimit = 3
const reminderMinutes = 30

function transportFor(channel: CasaNotificationChannel, override?: CasaTransport) {
  return override ?? resolveCasaTransport(channel)
}

type JobResult = "queued" | "sent" | "duplicate" | "failed" | "held" | "skipped"

function jobId(parts: string) {
  return createHash("sha256").update(parts).digest("hex").slice(0, 40)
}

function alreadyExists(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : ""
  return code === "6" || code === "already-exists" || code.includes("ALREADY_EXISTS")
}

async function queueJob(id: string, fields: Record<string, unknown>) {
  assertCasaDataTarget()
  try {
    await casaDocumentRef("reservationMail", id).create({
      fixture: true,
      purpose: "test",
      manual: false,
      status: "queued",
      attempts: 0,
      lastError: null,
      providerId: null,
      nextAttemptAt: null,
      createdAt: new Date().toISOString(),
      ...fields,
    })
    return "queued" as const
  } catch (error) {
    if (alreadyExists(error)) return "duplicate" as const
    throw error
  }
}

async function deliverJob(id: string, transport: CasaTransport, now = new Date()): Promise<JobResult> {
  assertCasaDataTarget()
  const ref = casaDocumentRef("reservationMail", id)
  const decision = await getDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) return "skipped" as const
    if (snap.get("status") === "sent") return "duplicate" as const
    const attempts = typeof snap.get("attempts") === "number" ? Number(snap.get("attempts")) : 0
    if (attempts >= attemptsLimit) return "failed" as const
    const next = snap.get("nextAttemptAt")
    if (typeof next === "string" && Date.parse(next) > now.getTime()) return "held" as const
    tx.set(ref, { status: "sending", attempts: attempts + 1 }, { merge: true })
    return "go" as const
  })
  if (decision !== "go") return decision
  const current = await ref.get()
  try {
    const htmlField = current.get("html")
    const sent = await transport({
      to: String(current.get("recipient") ?? ""),
      subject: String(current.get("subject") ?? ""),
      text: String(current.get("text") ?? ""),
      html: typeof htmlField === "string" && htmlField.length > 0 ? htmlField : null,
      idempotencyKey: id,
    })
    await ref.set({ status: "sent", providerId: sent.id, lastError: null, nextAttemptAt: null }, { merge: true })
    return "sent"
  } catch (error) {
    const reason = error instanceof Error ? error.message : "fallo"
    await ref.set(
      { status: "failed", lastError: reason.slice(0, 180), nextAttemptAt: new Date(now.getTime() + 60_000).toISOString() },
      { merge: true },
    )
    return "failed"
  }
}

async function sendCasaMessage(input: {
  channel: "email" | "whatsapp"
  kind: CasaMessageKind
  key: string
  recipient: string
  message: { subject: string; text: string; html?: string | null }
  reservationId?: string
  transport?: CasaTransport
}) {
  if (!input.recipient) return "skipped" as const
  const id = jobId(`${input.channel}|${input.kind}|${input.key}`)
  const queued = await queueJob(id, {
    channel: input.channel,
    kind: input.kind,
    reservationId: input.reservationId ?? null,
    recipient: input.recipient,
    subject: input.message.subject,
    text: input.message.text,
    html: input.channel === "email" ? input.message.html : null,
  })
  if (queued === "duplicate") {
    const status = await deliverJob(id, transportFor(input.channel, input.transport))
    return status === "sent" ? "duplicate" : status
  }
  return deliverJob(id, transportFor(input.channel, input.transport))
}

async function notifyCasaReservation(id: string, kind: CasaMessageKind) {
  assertCasaDataTarget()
  const snap = await casaDocumentRef("reservations", id).get()
  if (!snap.exists) return []
  const data = snap.data() ?? {}
  const message = casaMessage({
    kind,
    customerName: String(data.customerName ?? ""),
    referenceCode: String(data.publicCode ?? ""),
    date: String(data.date ?? ""),
    time: String(data.start ?? ""),
    partySize: typeof data.partySize === "number" ? data.partySize : 0,
    zoneName: String(data.zoneName ?? ""),
    email: String(data.customerEmail ?? ""),
  })
  const revision = String(data.revision ?? 1)
  const results = []
  results.push(
    await sendCasaMessage({
      channel: "email",
      kind,
      key: `${id}|${revision}`,
      recipient: String(data.customerEmail ?? ""),
      message,
      reservationId: id,
    }),
  )
  const phone = String(data.customerPhone ?? "").replace(/\D/g, "")
  results.push(
    await sendCasaMessage({
      channel: "whatsapp",
      kind,
      key: `${id}|${revision}`,
      recipient: phone,
      message,
      reservationId: id,
    }),
  )
  const noticeId = jobId(`notice|${kind}|${id}|${revision}`)
  try {
    await casaDocumentRef("staffNotifications", noticeId).create({
      fixture: true,
      purpose: "test",
      reservationId: id,
      kind,
      title: message.subject,
      body: `${String(data.publicCode ?? "")} · ${String(data.date ?? "")} ${String(data.start ?? "")} · ${typeof data.partySize === "number" ? data.partySize : 0} personas`,
      at: new Date().toISOString(),
      read: false,
    })
  } catch (error) {
    if (!alreadyExists(error)) throw error
  }
  return results
}

async function notifyCasaInvitation(email: string, token: string) {
  const message = casaMessage({
    kind: "invitation",
    customerName: email,
    referenceCode: "INVITACION",
    date: "",
    time: "",
    partySize: 0,
    zoneName: "",
    email,
    token,
  })
  return sendCasaMessage({ channel: "email", kind: "invitation", key: `${email}|${token.slice(0, 12)}`, recipient: email, message })
}

async function sweepCasaReminders(now = new Date()) {
  assertCasaDataTarget()
  const today = santiagoParts(now)
  const snap = await getDb().collection("branches").doc("casa-piu").collection("reservations").where("date", "==", today.iso).limit(40).get()
  const sent: string[] = []
  for (const item of snap.docs) {
    const data = item.data()
    if (data.status !== "confirmed" || typeof data.start !== "string") continue
    const [hour, minute] = data.start.split(":").map(Number)
    const until = hour * 60 + minute - today.minutes
    if (until < 0 || until > reminderMinutes) continue
    await notifyCasaReservation(item.id, "reminder")
    sent.push(item.id)
  }
  return sent
}

async function listCasaNotices(actor: unknown) {
  await requireCasaPermission(actor, "reservations.read")
  const snap = await getDb().collection("branches").doc("casa-piu").collection("staffNotifications").orderBy("at", "desc").limit(30).get()
  return snap.docs.map((item) => {
    const read = item.get("read") === true
    return {
      id: item.id,
      title: String(item.get("title") ?? "Aviso"),
      kind: String(item.get("kind") ?? ""),
      body: String(item.get("body") ?? ""),
      reservationId: typeof item.get("reservationId") === "string" ? item.get("reservationId") : "",
      at: String(item.get("at") ?? ""),
      unread: !read,
    }
  })
}

async function markCasaNoticesRead(actor: unknown, ids: string[]) {
  await requireCasaPermission(actor, "reservations.read")
  const unique = [...new Set(ids)].filter((id) => id.length > 0 && id.length <= 120).slice(0, 20)
  const root = getDb().collection("branches").doc("casa-piu").collection("staffNotifications")
  await Promise.all(unique.map((id) => root.doc(id).update({ read: true }).catch(() => undefined)))
}

export { deliverJob, listCasaNotices, markCasaNoticesRead, notifyCasaInvitation, notifyCasaReservation, simulatedCasaTransport, sweepCasaReminders }
export type { CasaTransport }
