import { createHash } from "node:crypto"

import { isCasaReservationMailKind, renderCasaMailMessage } from "@/lib/casa/mail/content"
import { CasaMailDeliveryError, type CasaMailTransport } from "@/lib/casa/mail/resend"
import type {
  CasaInvitationMailSnapshot,
  CasaMailClock,
  CasaMailJob,
  CasaMailMode,
  CasaMailOutcome,
  CasaMailStore,
  CasaReservationMailSnapshot,
} from "@/lib/casa/mail/types"
import type { CasaMessageKind } from "@/lib/casa/messages"
import { storedReservationEmail } from "@/lib/reservations/email"
import type { ReservationStatus } from "@/lib/reservations/types"

const mailAttempts = 3
const leaseMs = 2 * 60 * 1000
const idempotencyWindowMs = 24 * 60 * 60 * 1000
const recoverLimit = 20

function emulatorActive(env: Record<string, string | undefined>) {
  const firestore = env.FIRESTORE_EMULATOR_HOST ?? ""
  const auth = env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
  return /^(127\.0\.0\.1|localhost):\d{2,5}$/.test(firestore) || /^(127\.0\.0\.1|localhost):\d{2,5}$/.test(auth)
}

function casaMailDeliveryMode(env: Record<string, string | undefined>): CasaMailMode {
  if (emulatorActive(env)) return "emulator_blocked"
  if (env.PIU_CASA_PRODUCTION !== "on") return "off"
  if (env.PIU_CASA_RESERVATION_EMAILS?.trim().toLowerCase() !== "on") return "off"
  if (!env.RESEND_API_KEY?.trim()) return "misconfigured"
  return "ready"
}

function casaMailActivationSince(env: { PIU_CASA_RESERVATION_EMAILS_SINCE?: string }) {
  const raw = env.PIU_CASA_RESERVATION_EMAILS_SINCE?.trim()
  if (!raw) return null
  const time = Date.parse(raw)
  if (Number.isNaN(time)) return null
  return new Date(time).toISOString()
}

function casaMailJobFromRecord(value: Record<string, unknown> | undefined): CasaMailJob | null {
  if (!value) return null
  const kind =
    typeof value.kind === "string" &&
    ["received", "confirmed", "rejected", "cancelled", "proposal", "reminder", "invitation"].includes(value.kind)
      ? (value.kind as CasaMessageKind)
      : null
  const status =
    value.status === "queued" ||
    value.status === "sending" ||
    value.status === "sent" ||
    value.status === "skipped" ||
    value.status === "failed" ||
    value.status === "requires_review"
      ? value.status
      : null
  if (!kind || !status) return null
  const text = (field: unknown) => (typeof field === "string" && field ? field : null)
  const resendId = text(value.resendId) ?? text(value.providerId)
  return {
    kind,
    reservationId: typeof value.reservationId === "string" ? value.reservationId : null,
    revision: typeof value.revision === "number" ? value.revision : null,
    status,
    attempts: typeof value.attempts === "number" ? value.attempts : 0,
    reason: text(value.reason),
    resendId,
    createdAt: text(value.createdAt),
    leaseUntil: text(value.leaseUntil),
    firstAttemptAt: text(value.firstAttemptAt),
    nextAttemptAt: text(value.nextAttemptAt),
    unknownOutcome: value.unknownOutcome === true,
    claimToken: text(value.claimToken),
    channel: "email",
  }
}

function casaReservationMailDocumentId(reservationId: string, kind: CasaMessageKind, revision: number) {
  return `${reservationId}_${kind}_r${revision}`
}

function casaInvitationMailDocumentId(email: string, token: string) {
  return `invitation_${createHash("sha256").update(`${email}|${token.slice(0, 24)}`).digest("hex").slice(0, 40)}`
}

function receivedStillApplies(status: ReservationStatus | null) {
  return status === "pending"
}

function confirmedStillApplies(status: ReservationStatus | null) {
  return status === "confirmed"
}

function rejectedStillApplies(status: ReservationStatus | null) {
  return status === "rejected"
}

function cancelledStillApplies(status: ReservationStatus | null) {
  return status === "cancelled"
}

function proposalStillApplies(status: ReservationStatus | null) {
  return status === "reschedule_requested"
}

function snapshotReady(snapshot: CasaReservationMailSnapshot) {
  if (!snapshot.email) return "no_email"
  if (!snapshot.customerName.trim() || !snapshot.referenceCode.trim() || !snapshot.date || !snapshot.time) return "invalid"
  if (!Number.isInteger(snapshot.partySize) || snapshot.partySize < 1) return "invalid"
  if (!snapshot.zoneName.trim()) return "invalid"
  if (!Number.isInteger(snapshot.revision) || snapshot.revision < 1) return "invalid"
  if (snapshot.kind === "received" && !receivedStillApplies(snapshot.status)) return "superseded"
  if (snapshot.kind === "confirmed" && !confirmedStillApplies(snapshot.status)) return "not_confirmed"
  if (snapshot.kind === "rejected" && !rejectedStillApplies(snapshot.status)) return "not_rejected"
  if (snapshot.kind === "cancelled" && !cancelledStillApplies(snapshot.status)) return "not_cancelled"
  if (snapshot.kind === "proposal" && !proposalStillApplies(snapshot.status)) return "not_proposal"
  if (snapshot.kind === "reminder" && !confirmedStillApplies(snapshot.status)) return "not_confirmed"
  return null
}

function backoffMs(attempts: number) {
  return Math.min(60, 5 * 2 ** Math.max(attempts - 1, 0)) * 60 * 1000
}

function withinIdempotencyWindow(job: CasaMailJob, now: Date) {
  if (!job.firstAttemptAt) return false
  return now.getTime() - Date.parse(job.firstAttemptAt) < idempotencyWindowMs
}

function beforeActivation(job: CasaMailJob, since: string | null) {
  if (!since) return false
  if (!job.createdAt) return true
  return job.createdAt < since
}

function recoverable(job: CasaMailJob, now: Date) {
  if (job.status === "sent" || job.status === "skipped" || job.status === "requires_review") return false
  if (job.nextAttemptAt && job.nextAttemptAt > now.toISOString()) return false
  if (job.status === "sending") {
    if (job.resendId) return true
    if (job.leaseUntil && job.leaseUntil > now.toISOString()) return false
    return true
  }
  if (job.status === "failed" && job.attempts >= mailAttempts && !job.unknownOutcome) return false
  return job.status === "queued" || job.status === "failed"
}

function claimDecision(job: CasaMailJob, now: Date, since: string | null): "send" | "review" | "wait" | "done" | "reconcile" | "before_activation" | "exhausted" {
  if (job.status === "sent" || job.status === "skipped") return "done"
  if (job.status === "requires_review") return "done"
  if (beforeActivation(job, since)) return "before_activation"
  if (job.status === "sending") {
    if (job.resendId) return "reconcile"
    if (job.leaseUntil && job.leaseUntil > now.toISOString()) return "wait"
    if (!withinIdempotencyWindow(job, now)) return "review"
    return "send"
  }
  if (job.unknownOutcome && !withinIdempotencyWindow(job, now)) return "review"
  if (job.attempts >= mailAttempts && !job.unknownOutcome) return "exhausted"
  if (job.nextAttemptAt && job.nextAttemptAt > now.toISOString()) return "wait"
  if (job.status === "queued" || job.status === "failed") return "send"
  return "wait"
}

async function skipCasaJob(store: CasaMailStore, id: string, job: CasaMailJob, reason: string): Promise<CasaMailOutcome> {
  const existing = await store.read(id)
  if (existing?.status === "sent") return { outcome: "duplicate" }
  if (existing?.status === "requires_review") return { outcome: "requires_review", reason: existing.reason ?? "requires_review" }
  const next: CasaMailJob = {
    ...job,
    status: "skipped",
    reason,
    leaseUntil: null,
    nextAttemptAt: null,
    claimToken: null,
    attempts: existing?.attempts ?? job.attempts,
    resendId: existing?.resendId ?? job.resendId,
    createdAt: existing?.createdAt ?? job.createdAt,
    firstAttemptAt: existing?.firstAttemptAt ?? job.firstAttemptAt,
    unknownOutcome: false,
  }
  if (!existing) await store.insert(id, next)
  else await store.commit(id, (current) => (current && current.status !== "sent" ? next : null))
  return { outcome: "skipped", reason }
}

async function supersedeQueuedReceived(store: CasaMailStore, reservationId: string, revision: number) {
  const last = Number.isInteger(revision) && revision > 0 ? Math.min(revision, 40) : 1
  for (let rev = 1; rev <= last; rev += 1) {
    const receivedId = casaReservationMailDocumentId(reservationId, "received", rev)
    await store.commit(receivedId, (received) => {
      if (!received || received.status !== "queued") return null
      return { ...received, status: "skipped", reason: "superseded", leaseUntil: null, nextAttemptAt: null, claimToken: null }
    })
  }
}

async function deliverCasaMail(
  store: CasaMailStore,
  id: string,
  snapshot: CasaReservationMailSnapshot | CasaInvitationMailSnapshot,
  transport: CasaMailTransport | null,
  mode: CasaMailMode,
  links: Parameters<typeof renderCasaMailMessage>[2],
  clock: CasaMailClock,
  baseJob: CasaMailJob,
): Promise<CasaMailOutcome> {
  const now = clock.now ?? new Date()
  const since = clock.since ?? null

  const jobRead = (await store.read(id)) ?? baseJob
  if (beforeActivation(jobRead, since)) return skipCasaJob(store, id, jobRead, "before_activation")
  if (clock.recover && !since) return { outcome: "held" }
  if (mode === "emulator_blocked" || mode !== "ready" || !transport) return { outcome: "held" }

  const job = jobRead
  const decision = claimDecision(job, now, since)
  if (decision === "done") return job.status === "sent" ? { outcome: "duplicate" } : { outcome: "skipped", reason: job.reason ?? "skipped" }
  if (decision === "wait") return job.status === "sending" ? { outcome: "in_flight" } : { outcome: "held" }
  if (decision === "exhausted") return { outcome: "failed", reason: "exhausted" }
  if (decision === "before_activation") return skipCasaJob(store, id, job, "before_activation")
  if (decision === "review") {
    await store.commit(id, (current) =>
      current ? { ...current, status: "requires_review", reason: "unknown_after_24h", leaseUntil: null, nextAttemptAt: null } : null,
    )
    return { outcome: "requires_review", reason: "unknown_after_24h" }
  }
  if (decision === "reconcile" && job.resendId) {
    await store.commit(id, (current) =>
      current?.resendId ? { ...current, status: "sent", reason: null, leaseUntil: null, unknownOutcome: false, nextAttemptAt: null } : null,
    )
    return { outcome: "sent", id: job.resendId }
  }

  const leaseUntil = new Date(now.getTime() + leaseMs).toISOString()
  const claimToken = `${now.getTime()}-${Math.random().toString(16).slice(2)}`
  const claimed = await store.commit(id, (current) => {
    if (!current) return null
    const again = claimDecision(current, now, since)
    if (again !== "send") return null
    return {
      ...current,
      status: "sending",
      attempts: current.attempts + 1,
      reason: null,
      leaseUntil,
      claimToken,
      firstAttemptAt: current.firstAttemptAt ?? now.toISOString(),
      nextAttemptAt: null,
      unknownOutcome: false,
    }
  })
  if (!claimed || claimed.claimToken !== claimToken) {
    const latest = claimed ?? (await store.read(id))
    if (latest?.status === "sent") return { outcome: "duplicate" }
    if (latest?.status === "sending") return { outcome: "in_flight" }
    return { outcome: "held" }
  }

  let rendered: ReturnType<typeof renderCasaMailMessage>
  try {
    if (snapshot.kind !== "invitation") {
      const block = snapshotReady(snapshot)
      if (block) return skipCasaJob(store, id, claimed, block)
      rendered = renderCasaMailMessage(snapshot.kind, snapshot, links)
    } else {
      rendered = renderCasaMailMessage(
        "invitation",
        {
          customerName: snapshot.customerName,
          referenceCode: "",
          date: "",
          time: "",
          partySize: 0,
          zoneName: "",
          token: snapshot.token,
        },
        links,
      )
    }
  } catch {
    await store.commit(id, (current) =>
      current ? { ...current, status: "failed", reason: "invalid", leaseUntil: null, unknownOutcome: false, nextAttemptAt: null } : null,
    )
    return { outcome: "failed", reason: "invalid" }
  }

  const to = snapshot.kind === "invitation" ? snapshot.email : snapshot.email
  if (!to) return skipCasaJob(store, id, claimed, "no_email")

  try {
    const sent = await transport({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: id,
    })
    await store.commit(id, (current) =>
      current ? { ...current, status: "sent", reason: null, resendId: sent.id, leaseUntil: null, unknownOutcome: false, nextAttemptAt: null } : null,
    )
    return { outcome: "sent", id: sent.id }
  } catch (error) {
    const unknown = error instanceof CasaMailDeliveryError && error.unknown
    if (unknown) {
      const nextAttemptAt = new Date(now.getTime() + backoffMs(claimed.attempts)).toISOString()
      await store.commit(id, (current) =>
        current
          ? {
              ...current,
              status: "sending",
              reason: "unknown",
              unknownOutcome: true,
              leaseUntil: nextAttemptAt,
              nextAttemptAt,
              resendId: current.resendId,
            }
          : null,
    )
      return { outcome: "failed", reason: "unknown" }
    }
    const nextAttemptAt = claimed.attempts >= mailAttempts ? null : new Date(now.getTime() + backoffMs(claimed.attempts)).toISOString()
    await store.commit(id, (current) =>
      current
        ? {
            ...current,
            status: "failed",
            reason: claimed.attempts >= mailAttempts ? "exhausted" : "provider",
            unknownOutcome: false,
            leaseUntil: null,
            nextAttemptAt,
            resendId: current.resendId,
          }
        : null,
    )
    return { outcome: "failed", reason: claimed.attempts >= mailAttempts ? "exhausted" : "provider" }
  }
}

async function placeCasaReservationMail(
  store: CasaMailStore,
  snapshot: CasaReservationMailSnapshot,
  transport: CasaMailTransport | null,
  mode: CasaMailMode,
  links: Parameters<typeof renderCasaMailMessage>[2],
  clock: CasaMailClock = {},
): Promise<CasaMailOutcome> {
  if (!snapshot.saved) return { outcome: "not_saved" }
  if (!isCasaReservationMailKind(snapshot.kind)) return { outcome: "skipped", reason: "invalid_kind" }
  const id = casaReservationMailDocumentId(snapshot.reservationId, snapshot.kind, snapshot.revision)
  if (snapshot.kind === "confirmed" || snapshot.kind === "rejected" || snapshot.kind === "cancelled") {
    await supersedeQueuedReceived(store, snapshot.reservationId, snapshot.revision)
  }
  const block = snapshotReady(snapshot)
  const now = clock.now ?? new Date()
  const createdAt = now.toISOString()
  const base: CasaMailJob = {
    kind: snapshot.kind,
    reservationId: snapshot.reservationId,
    revision: snapshot.revision,
    status: "queued",
    attempts: 0,
    reason: null,
    resendId: null,
    createdAt,
    leaseUntil: null,
    firstAttemptAt: null,
    nextAttemptAt: null,
    unknownOutcome: false,
    claimToken: null,
    channel: "email",
  }
  if (block) return skipCasaJob(store, id, base, block)
  const existing = await store.read(id)
  if (!existing) await store.insert(id, base)
  else if (existing.status === "sent" || existing.status === "queued" || existing.status === "sending") {
    return { outcome: "duplicate" }
  }
  return deliverCasaMail(store, id, snapshot, transport, mode, links, clock, existing ?? base)
}

async function placeCasaInvitationMail(
  store: CasaMailStore,
  snapshot: CasaInvitationMailSnapshot,
  transport: CasaMailTransport | null,
  mode: CasaMailMode,
  links: Parameters<typeof renderCasaMailMessage>[2],
  clock: CasaMailClock = {},
): Promise<CasaMailOutcome> {
  const email = storedReservationEmail(snapshot.email)
  if (!email) return { outcome: "skipped", reason: "no_email" }
  const id = casaInvitationMailDocumentId(email, snapshot.token)
  const now = clock.now ?? new Date()
  const base: CasaMailJob = {
    kind: "invitation",
    reservationId: null,
    revision: null,
    status: "queued",
    attempts: 0,
    reason: null,
    resendId: null,
    createdAt: now.toISOString(),
    leaseUntil: null,
    firstAttemptAt: null,
    nextAttemptAt: null,
    unknownOutcome: false,
    claimToken: null,
    channel: "email",
  }
  const existing = await store.read(id)
  if (!existing) await store.insert(id, base)
  else if (existing.status === "sent") return { outcome: "duplicate" }
  return deliverCasaMail(store, id, { ...snapshot, email }, transport, mode, links, clock, existing ?? base)
}

async function recoverCasaReservationMail(
  store: CasaMailStore,
  load: (id: string) => Promise<CasaReservationMailSnapshot | CasaInvitationMailSnapshot | null>,
  transport: CasaMailTransport | null,
  mode: CasaMailMode,
  links: Parameters<typeof renderCasaMailMessage>[2],
  clock: { now?: Date; since?: string | null } = {},
) {
  const now = clock.now ?? new Date()
  const since = clock.since ?? null
  if (mode !== "ready" || !since) return { sent: 0, skipped: 0, reviewed: 0, held: true }
  const due = await store.listDue(now, recoverLimit)
  let sent = 0
  let skipped = 0
  let reviewed = 0
  for (const item of due) {
    if (item.job.kind === "invitation") continue
    const snap = await load(item.id)
    if (!snap) continue
    if (
      item.job.kind === "cancelled" &&
      snap.kind !== "invitation" &&
      item.job.revision != null &&
      snap.revision !== item.job.revision
    ) {
      await store.commit(item.id, (job) =>
        job && job.status !== "sent"
          ? { ...job, status: "skipped", reason: "superseded", leaseUntil: null, nextAttemptAt: null, claimToken: null }
          : null,
      )
      skipped += 1
      continue
    }
    const outcome = await deliverCasaMail(store, item.id, snap, transport, mode, links, { now, since, recover: true }, item.job)
    if (outcome.outcome === "sent") sent += 1
    if (outcome.outcome === "skipped") skipped += 1
    if (outcome.outcome === "requires_review") reviewed += 1
  }
  return { sent, skipped, reviewed, held: false }
}

export {
  casaInvitationMailDocumentId,
  casaMailActivationSince,
  casaMailDeliveryMode,
  casaMailJobFromRecord,
  casaReservationMailDocumentId,
  mailAttempts,
  placeCasaInvitationMail,
  placeCasaReservationMail,
  recoverable,
  recoverCasaReservationMail,
  recoverLimit,
}