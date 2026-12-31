import "server-only"

import type { Firestore } from "firebase-admin/firestore"

import {
  casaMailActivationSince,
  casaMailDeliveryMode,
  casaMailJobFromRecord,
  placeCasaInvitationMail,
  placeCasaReservationMail,
  recoverCasaReservationMail,
  recoverable,
  recoverLimit,
} from "@/lib/casa/mail/dispatch"
import { casaMailLinks, casaResendTransport } from "@/lib/casa/mail/resend"
import type { CasaReservationMailKind } from "@/lib/casa/mail/render"
import type { CasaMailJob, CasaMailStore, CasaReservationMailSnapshot } from "@/lib/casa/mail/types"
import type { CasaMessageKind } from "@/lib/casa/messages"
import { isCasaReservationMailKind } from "@/lib/casa/mail/content"
import { storedReservationEmail } from "@/lib/reservations/email"
import { unwrapTrackingSecret } from "@/lib/reservations/tracking"
import type { ReservationStatus } from "@/lib/reservations/types"
import { assertCasaDataTarget, casaBackgroundJobsEnabled } from "@/lib/casa/target"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

const sweepLeaseMs = 4 * 60 * 1000

function asStatus(value: unknown): ReservationStatus | null {
  const statuses: ReservationStatus[] = [
    "pending",
    "confirmed",
    "rejected",
    "reschedule_requested",
    "cancelled",
    "arrived",
    "completed",
  ]
  return typeof value === "string" && statuses.includes(value as ReservationStatus) ? (value as ReservationStatus) : null
}

function casaFirestoreMailStore(db: Firestore): CasaMailStore {
  const col = db.collection("branches").doc("casa-piu").collection("reservationMail")
  return {
    async read(id) {
      const snap = await col.doc(id).get()
      return snap.exists ? casaMailJobFromRecord(snap.data() as Record<string, unknown>) : null
    },
    async insert(id, job) {
      try {
        const now = new Date().toISOString()
        await col.doc(id).create({
          ...job,
          fixture: true,
          purpose: "test",
          channel: "email",
          createdAt: job.createdAt ?? now,
          updatedAt: now,
        })
        return true
      } catch (error) {
        const code = typeof error === "object" && error && "code" in error ? String(error.code) : ""
        if (code === "6" || code === "already-exists") return false
        throw error
      }
    },
    async commit(id, change) {
      const ref = col.doc(id)
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        const current = snap.exists ? casaMailJobFromRecord(snap.data() as Record<string, unknown>) : null
        const next = change(current)
        if (!next) return current
        const updatedAt = new Date().toISOString()
        tx.set(ref, { ...next, updatedAt }, { merge: true })
        return next
      })
    },
    async listDue(now, limit) {
      const capped = Math.min(Math.max(limit, 1), recoverLimit)
      const [queued, failed, sending] = await Promise.all([
        col.where("status", "==", "queued").limit(capped).get(),
        col.where("status", "==", "failed").limit(capped).get(),
        col.where("status", "==", "sending").limit(capped).get(),
      ])
      const items: Array<{ id: string; job: CasaMailJob }> = []
      for (const doc of [...queued.docs, ...failed.docs, ...sending.docs]) {
        const job = casaMailJobFromRecord(doc.data() as Record<string, unknown>)
        if (!job || job.channel !== "email" || job.kind === "invitation" || !recoverable(job, now)) continue
        items.push({ id: doc.id, job })
        if (items.length >= capped) break
      }
      return items
    },
  }
}

async function loadCasaReservationSnapshot(reservationId: string, kind: CasaReservationMailKind, revision: number): Promise<CasaReservationMailSnapshot> {
  const empty: CasaReservationMailSnapshot = {
    saved: false,
    reservationId,
    kind,
    revision,
    status: null,
    email: null,
    customerName: "",
    referenceCode: "",
    date: "",
    time: "",
    partySize: 0,
    zoneName: "",
    trackingToken: null,
  }
  const snap = await casaDocumentRef("reservations", reservationId).get()
  if (!snap.exists) return empty
  const data = snap.data() ?? {}
  const rev = typeof data.revision === "number" ? data.revision : revision
  const trackingId = typeof data.trackingId === "string" ? data.trackingId : ""
  let trackingToken: string | null = null
  if (trackingId) {
    const access = await casaDocumentRef("reservationAccess", trackingId).get()
    const wrapped = access.get("wrapped")
    if (access.exists && access.get("revokedAt") == null && typeof wrapped === "string") {
      trackingToken = unwrapTrackingSecret(wrapped, reservationId)
    }
  }
  const zone =
    typeof data.zoneName === "string" && data.zoneName.trim()
      ? data.zoneName
      : data.preferredZone === "terrace"
        ? "Terraza"
        : "Casa PIÙ"
  return {
    saved: true,
    reservationId,
    kind,
    revision: rev,
    status: asStatus(data.status),
    email: storedReservationEmail(data.customerEmail),
    customerName: typeof data.customerName === "string" ? data.customerName : typeof data.name === "string" ? data.name : "",
    referenceCode: typeof data.referenceCode === "string" && data.referenceCode ? data.referenceCode : typeof data.publicCode === "string" ? data.publicCode : "",
    date: typeof data.date === "string" ? data.date : "",
    time: typeof data.preferredTime === "string" && data.preferredTime ? data.preferredTime : typeof data.start === "string" ? data.start : "",
    partySize: typeof data.partySize === "number" ? data.partySize : 0,
    zoneName: zone,
    trackingToken,
  }
}

function openCasaMail(env: Record<string, string | undefined>) {
  const mode = casaMailDeliveryMode(env)
  const since = casaMailActivationSince(env)
  return {
    mode,
    since,
    transport: mode === "ready" ? casaResendTransport(env) : null,
    links: casaMailLinks(env),
  }
}

async function enqueueCasaReservationMail(
  input: { reservationId: string; kind: CasaMessageKind; revision: number },
  env: Record<string, string | undefined> = process.env,
) {
  assertCasaDataTarget()
  if (!isCasaReservationMailKind(input.kind)) return { outcome: "skipped" as const, reason: "invalid_kind" }
  const opened = openCasaMail(env)
  const snapshot = await loadCasaReservationSnapshot(input.reservationId, input.kind, input.revision)
  try {
    return await placeCasaReservationMail(casaFirestoreMailStore(getDb()), snapshot, opened.transport, opened.mode, opened.links, {
      since: opened.since,
    })
  } catch {
    console.error(
      JSON.stringify({ event: "casa_reservation_mail_failed", reservationId: input.reservationId, kind: input.kind, reason: "store" }),
    )
    return { outcome: "failed" as const, reason: "store" }
  }
}

async function enqueueCasaInvitationMail(input: { email: string; token: string }, env: Record<string, string | undefined> = process.env) {
  assertCasaDataTarget()
  const opened = openCasaMail(env)
  try {
    return await placeCasaInvitationMail(
      casaFirestoreMailStore(getDb()),
      { kind: "invitation", email: input.email, customerName: input.email, token: input.token },
      opened.transport,
      opened.mode,
      opened.links,
      { since: opened.since },
    )
  } catch {
    console.error(JSON.stringify({ event: "casa_invitation_mail_failed", reason: "store" }))
    return { outcome: "failed" as const, reason: "store" }
  }
}

async function claimCasaMailSweep(now: Date) {
  const ref = casaDocumentRef("system", "mailSweep")
  return getDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const leaseUntil = typeof snap.get("leaseUntil") === "string" ? snap.get("leaseUntil") : null
    if (leaseUntil && leaseUntil > now.toISOString()) return false
    const nextLease = new Date(now.getTime() + sweepLeaseMs).toISOString()
    tx.set(ref, { leaseUntil: nextLease, updatedAt: now.toISOString() }, { merge: true })
    return true
  })
}

async function releaseCasaMailSweep(now: Date) {
  await casaDocumentRef("system", "mailSweep").set({ leaseUntil: null, updatedAt: now.toISOString() }, { merge: true })
}

async function sweepCasaReservationMail(env: Record<string, string | undefined> = process.env) {
  if (!casaBackgroundJobsEnabled(env)) {
    return { sent: 0, skipped: 0, reviewed: 0, held: true, concurrent: false, closed: true }
  }
  assertCasaDataTarget()
  const now = new Date()
  const claimed = await claimCasaMailSweep(now)
  if (!claimed) return { sent: 0, skipped: 0, reviewed: 0, held: true, concurrent: true }
  const opened = openCasaMail(env)
  try {
    const store = casaFirestoreMailStore(getDb())
    const result = await recoverCasaReservationMail(
      store,
      async (id) => {
        const job = await store.read(id)
        if (!job || job.kind === "invitation" || !job.reservationId || job.revision == null) return null
        return loadCasaReservationSnapshot(job.reservationId, job.kind, job.revision)
      },
      opened.transport,
      opened.mode,
      opened.links,
      { now, since: opened.since },
    )
    return { ...result, concurrent: false }
  } finally {
    await releaseCasaMailSweep(now)
  }
}

export { enqueueCasaInvitationMail, enqueueCasaReservationMail, sweepCasaReservationMail }