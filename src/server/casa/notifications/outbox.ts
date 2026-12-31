import "server-only"

import { createHash } from "node:crypto"

import { casaMessage, type CasaMessageKind } from "@/lib/casa/messages"
import { isCasaReservationMailKind } from "@/lib/casa/mail/content"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaPermission } from "@/server/casa/authorization/service"
import { assertCasaDataTarget, casaBackgroundJobsEnabled } from "@/lib/casa/target"
import { enqueueCasaInvitationMail, enqueueCasaReservationMail } from "@/server/casa/notifications/mail"
import { simulatedCasaTransport, type CasaTransport } from "@/server/casa/notifications/transport"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

const reminderMinutes = 30

function jobId(parts: string) {
  return createHash("sha256").update(parts).digest("hex").slice(0, 40)
}

function alreadyExists(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : ""
  return code === "6" || code === "already-exists" || code.includes("ALREADY_EXISTS")
}

async function notifyCasaReservation(id: string, kind: CasaMessageKind) {
  assertCasaDataTarget()
  const snap = await casaDocumentRef("reservations", id).get()
  if (!snap.exists) return []
  const data = snap.data() ?? {}
  const revision = typeof data.revision === "number" ? data.revision : 1
  const results: string[] = []
  if (isCasaReservationMailKind(kind)) {
    const outcome = await enqueueCasaReservationMail({ reservationId: id, kind, revision })
    results.push(outcome.outcome)
  }
  const message = casaMessage({
    kind,
    customerName: String(data.customerName ?? ""),
    referenceCode: String(data.referenceCode ?? data.publicCode ?? ""),
    date: String(data.date ?? ""),
    time: String(data.preferredTime ?? data.start ?? ""),
    partySize: typeof data.partySize === "number" ? data.partySize : 0,
    zoneName: String(data.zoneName ?? "Casa PIÙ"),
    email: String(data.customerEmail ?? ""),
  })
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
  const outcome = await enqueueCasaInvitationMail({ email, token })
  return outcome.outcome
}

async function sweepCasaReminders(now = new Date()) {
  if (!casaBackgroundJobsEnabled()) return []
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
  const unique = [...new Set(ids)].filter((item) => item.length > 0 && item.length <= 120).slice(0, 20)
  const root = getDb().collection("branches").doc("casa-piu").collection("staffNotifications")
  await Promise.all(unique.map((id) => root.doc(id).update({ read: true }).catch(() => undefined)))
}

export { listCasaNotices, markCasaNoticesRead, notifyCasaInvitation, notifyCasaReservation, simulatedCasaTransport, sweepCasaReminders }
export type { CasaTransport }