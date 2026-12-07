import "server-only"

import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt } from "node:crypto"

import { type DocumentReference, type Transaction } from "firebase-admin/firestore"

import { CasaDataError } from "@/lib/casa/errors"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { legalDocumentVersion } from "@/lib/legal/meta"
import { requireDocumentId, requireVisitDate } from "@/lib/casa/ids"
import type { CasaOperationsGraph } from "@/lib/casa/operations"
import {
  casaRequestHash,
  casaReservationLimits,
  casaSlotOptions,
  casaStatusConsumes,
  casaTransition,
  explainCasaSlot,
  claimCasaReference,
  casaPublicReferenceMax,
  minutesToClock,
  parseCasaReservationChange,
  parseCasaReservationRequest,
  readCasaDay,
  type CasaOccupation,
  type CasaReservationAction,
  type CasaReservationRequest,
} from "@/lib/casa/reservations"
import { assertCasaReadyForOperations, casaBranchSnapshot } from "@/lib/casa/state"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { clockToMinutes } from "@/lib/casa/time"
import { canTransition } from "@/lib/reservations/transitions"
import type { ReservationStatus } from "@/lib/reservations/types"
import {
  readCasaCoordination,
  readCasaDayCoordination,
  readCasaOperationsGraph,
  writeCasaDayCoordination,
} from "@/server/casa/operations/service"
import { runCasaReservationTransaction, runCasaTransaction } from "@/server/casa/firestore-transaction"
import { notifyCasaReservation } from "@/server/casa/notifications/outbox"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

type DrillResult = {
  id: string
  publicCode: string
  token: string
  repeated: boolean
  status: string
}

function sealToken(credential: string, token: string) {
  const key = createHash("sha256").update(credential).digest()
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()])
  return {
    iv: iv.toString("base64url"),
    ciphertext: encrypted.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
  }
}

function openToken(credential: string, sealed: { iv?: unknown; ciphertext?: unknown; tag?: unknown }) {
  if (typeof sealed.iv !== "string" || typeof sealed.ciphertext !== "string" || typeof sealed.tag !== "string") {
    throw new CasaDataError("invalid-document")
  }
  const key = createHash("sha256").update(credential).digest()
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64url"))
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(sealed.ciphertext, "base64url")), decipher.final()]).toString("utf8")
}

async function chargeRate(kind: "create" | "availability" | "status", key: string, limit: number, now: Date) {
  await getDb().runTransaction(async (tx) => {
    const rate = await readRate(tx, kind, key, limit, now)
    writeRate(tx, rate)
  })
}

function tokenHash(value: string) {
  return createHash("sha256").update(value).digest("hex")
}

function rateBucket(kind: string, key: string, now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  const hour = value("hour") === "24" ? "00" : value("hour")
  const digest = createHash("sha256").update(key).digest("hex").slice(0, 16)
  return requireDocumentId(`${kind}-${value("year")}${value("month")}${value("day")}${hour}-${digest}`)
}

async function readRate(tx: Transaction, kind: "create" | "availability" | "status", key: string, limit: number, now: Date) {
  const id = rateBucket(kind, key, now)
  const ref = casaDocumentRef(kind === "status" ? "reservationStatusRate" : "reservationRate", id)
  const snap = await tx.get(ref)
  const hits = snap.exists && typeof snap.data()?.hits === "number" ? snap.data()?.hits : 0
  if (hits >= limit) throw new CasaDataError("conflict", "rate")
  return { ref, hits }
}

function writeRate(tx: Transaction, rate: { ref: DocumentReference; hits: number }) {
  tx.set(rate.ref, { fixture: true, purpose: "test", hits: rate.hits + 1 })
}

function reservationRecord(input: {
  request: CasaReservationRequest
  hash: string
  code: string
  assignment: { tableIds: string[]; startMin: number; endMin: number }
  zoneName: string
  duration: number
  status: string
  stamp: string
  event: string
  marketingConsent?: boolean
  termsAcceptedAt?: string
  termsAcceptedVersion?: string
}) {
  return {
    fixture: true as const,
    purpose: "test" as const,
    requestHash: input.hash,
    publicCode: input.code,
    date: input.request.date,
    start: minutesToClock(input.assignment.startMin),
    end: minutesToClock(input.assignment.endMin),
    durationMinutes: input.duration,
    partySize: input.request.partySize,
    zoneId: input.request.zoneId,
    zoneName: input.zoneName,
    tableIds: input.assignment.tableIds,
    customerName: input.request.customerName,
    customerPhone: input.request.customerPhone,
    customerEmail: input.request.customerEmail,
    notes: input.request.notes,
    status: input.status,
    channel: "drill" as const,
    revision: 1,
    events: [{ type: input.event, at: input.stamp }],
    createdAt: input.stamp,
    updatedAt: input.stamp,
    ...(input.termsAcceptedAt
      ? { termsAcceptedAt: input.termsAcceptedAt, termsAcceptedVersion: input.termsAcceptedVersion ?? null }
      : {}),
    ...(typeof input.marketingConsent === "boolean"
      ? {
          marketingConsent: input.marketingConsent,
          ...(input.marketingConsent ? { marketingConsentAt: input.stamp, marketingConsentSource: "web_reservation" } : {}),
        }
      : {}),
  }
}

function loadOccupations(date: string, data: unknown) {
  return readCasaDay(date, data).occupations.map((occupation) => ({ ...occupation, date }))
}

async function loadDay(tx: Transaction, date: string) {
  const ref = casaDocumentRef("reservationDays", requireVisitDate(date))
  const snap = await tx.get(ref)
  if (!snap.exists) return { ref, codes: [] as string[], occupations: [] as CasaOccupation[] }
  const parsed = readCasaDay(date, snap.data())
  return { ref, codes: parsed.codes, occupations: loadOccupations(date, snap.data()) }
}

function writeDay(tx: Transaction, ref: DocumentReference, date: string, codes: string[], occupations: CasaOccupation[], stamp: string) {
  if (occupations.length > casaReservationLimits.occupationsPerDay) throw new CasaDataError("conflict", "day")
  tx.set(ref, { fixture: true, purpose: "test", date, codes, occupations, updatedAt: stamp })
}

async function planCasaReservationDayCoordination(tx: Transaction, dates: string[]) {
  const planned: { ref: DocumentReference; revision: number }[] = []
  for (const date of [...new Set(dates)]) {
    planned.push(await readCasaDayCoordination(tx, date))
  }
  return planned
}

function commitCasaReservationDayCoordination(
  tx: Transaction,
  planned: { ref: DocumentReference; revision: number }[],
  stamp: string,
) {
  for (const item of planned) writeCasaDayCoordination(tx, item, stamp)
}

async function latchCasaOperationsConfig(tx: Transaction) {
  await readCasaCoordination(tx)
}

async function drillCasaAvailability(input: {
  date: string
  partySize: number
  zoneId: string
  now: Date
  rateKey: string
}) {
  assertLegacyReservationWritesAllowed()
  assertCasaDataTarget()
  await chargeRate("availability", input.rateKey, casaReservationLimits.availabilityPerHour, input.now)
  requireVisitDate(input.date)
  requireDocumentId(input.zoneId)
  let slots: string[] = []
  await runCasaTransaction(async (tx) => {
    const graph = await readCasaOperationsGraph(tx)
    const day = await loadDay(tx, input.date)
    slots = casaSlotOptions({
      graph,
      occupations: day.occupations,
      date: input.date,
      partySize: input.partySize,
      zoneId: input.zoneId,
      now: input.now,
      branchDisabled: casaBranchSnapshot().status !== "active",
      drill: true,
    })
  })
  return slots
}

function resultFromExisting(credential: string, reservationId: string, data: Record<string, unknown>, sealed: { iv?: unknown; ciphertext?: unknown; tag?: unknown }, repeated: boolean): DrillResult {
  return {
    id: reservationId,
    publicCode: String(data.publicCode ?? ""),
    token: openToken(credential, sealed),
    repeated,
    status: String(data.status ?? "pending"),
  }
}

function consentFromReservationPayload(raw: unknown) {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const accepted = source.termsAccepted === true
  return {
    marketingConsent: source.marketingOptIn === true,
    termsAcceptedAt: accepted ? new Date().toISOString() : undefined,
    termsAcceptedVersion: accepted ? legalDocumentVersion : undefined,
  }
}

async function drillCasaReservation(raw: unknown, now: Date, rateKey: string, gate?: (tx: Transaction) => Promise<void>): Promise<DrillResult> {
  assertLegacyReservationWritesAllowed()
  assertCasaDataTarget()
  const consent = consentFromReservationPayload(raw)
  let request: CasaReservationRequest
  try {
    request = parseCasaReservationRequest(raw)
  } catch (error) {
    await chargeRate("create", rateKey, casaReservationLimits.createsPerHour, now)
    throw error
  }
  const hash = casaRequestHash(request)
  const idemRef = casaDocumentRef("reservationIdempotency", tokenHash(request.idempotencyKey))
  const prior = await idemRef.get()
  if (prior.exists) {
    if (prior.data()?.requestHash !== hash) {
      await chargeRate("create", rateKey, casaReservationLimits.createsPerHour, now)
      throw new CasaDataError("conflict", "idempotency")
    }
    const reservationId = String(prior.data()?.reservationId ?? "")
    const reservation = await casaDocumentRef("reservations", requireDocumentId(reservationId)).get()
    if (!reservation.exists) throw new CasaDataError("invalid-document")
    return resultFromExisting(request.idempotencyKey, reservationId, reservation.data() ?? {}, prior.data() ?? {}, true)
  }
  await chargeRate("create", rateKey, casaReservationLimits.createsPerHour, now)
  let result: DrillResult = { id: "", publicCode: "", token: "", repeated: false, status: "pending" }
  await runCasaReservationTransaction(async (tx) => {
    if (gate) await gate(tx)
    await latchCasaOperationsConfig(tx)
    const dayCoordination = await planCasaReservationDayCoordination(tx, [request.date])
    const current = await tx.get(idemRef)
    const graph = await readCasaOperationsGraph(tx)
    const day = await loadDay(tx, request.date)
    if (current.exists) {
      if (current.data()?.requestHash !== hash) throw new CasaDataError("conflict", "idempotency")
      const reservationId = String(current.data()?.reservationId ?? "")
      const reservation = await tx.get(casaDocumentRef("reservations", requireDocumentId(reservationId)))
      if (!reservation.exists) throw new CasaDataError("invalid-document")
      result = resultFromExisting(request.idempotencyKey, reservationId, reservation.data() ?? {}, current.data() ?? {}, true)
      return
    }
    const decision = explainCasaSlot({
      graph,
      occupations: day.occupations,
      request,
      now,
      branchDisabled: casaBranchSnapshot().status !== "active",
      drill: true,
    })
    if (!decision.ok) throw new CasaDataError("unavailable", decision.reason)
    let code = claimCasaReference(new Set(day.codes), () => randomInt(0, casaPublicReferenceMax))
    if (code) {
      const taken = await tx.get(casaDocumentRef("reservationCodes", code))
      if (taken.exists) code = null
    }
    if (!code || !graph.settings?.policies.durationMinutes) throw new CasaDataError("unavailable", "code")
    const reservationId = randomBytes(16).toString("hex")
    const token = randomBytes(32).toString("hex")
    const stamp = now.toISOString()
    const record = reservationRecord({
      request,
      hash,
      code,
      assignment: decision.assignment,
      zoneName: decision.zoneName,
      duration: graph.settings.policies.durationMinutes,
      status: "pending",
      stamp,
      event: "created",
      marketingConsent: consent.marketingConsent,
      termsAcceptedAt: consent.termsAcceptedAt,
      termsAcceptedVersion: consent.termsAcceptedVersion,
    })
    const occupation: CasaOccupation = {
      reservationId,
      tableIds: decision.assignment.tableIds,
      zoneId: request.zoneId,
      date: request.date,
      startMin: decision.assignment.startMin,
      endMin: decision.assignment.endMin,
      covers: request.partySize,
      consuming: true,
      kind: "reservation",
      expiresAt: null,
    }
    if (day.occupations.length >= casaReservationLimits.occupationsPerDay) throw new CasaDataError("conflict", "day")
    tx.create(casaDocumentRef("reservations", reservationId), record)
    writeDay(tx, day.ref, request.date, [...day.codes, code], [...day.occupations, occupation], stamp)
    tx.create(casaDocumentRef("reservationAccess", tokenHash(token)), {
      fixture: true,
      purpose: "test",
      reservationId,
      tokenHash: tokenHash(token),
      createdAt: stamp,
    })
    tx.create(idemRef, {
      fixture: true,
      purpose: "test",
      requestHash: hash,
      reservationId,
      ...sealToken(request.idempotencyKey, token),
      createdAt: stamp,
    })
    tx.create(casaDocumentRef("reservationCodes", code), {
      fixture: true,
      purpose: "test",
      reservationId,
      createdAt: stamp,
    })
    tx.create(casaDocumentRef("auditLogs", `${reservationId}-created`), {
      fixture: true,
      purpose: "test",
      action: "reservation-created",
      at: stamp,
    })
    commitCasaReservationDayCoordination(tx, dayCoordination, stamp)
    result = { id: reservationId, publicCode: code, token, repeated: false, status: "pending" }
  })
  if (!result.repeated) await notifyCasaReservation(result.id, "received").catch(() => undefined)
  return result
}

type CasaStaffExtra = { notes?: string; tableIds?: string[]; proposedDate?: string; proposedTime?: string; proposedZoneId?: string }

async function applyTransition(
  id: string,
  action: CasaReservationAction,
  now: Date,
  nextRequest?: CasaReservationRequest,
  gate?: (tx: Transaction) => Promise<void>,
  extra?: CasaStaffExtra,
) {
  assertLegacyReservationWritesAllowed()
  assertCasaDataTarget()
  const documentId = requireDocumentId(id)
  let status = ""
  await runCasaReservationTransaction(async (tx) => {
    if (gate) await gate(tx)
    await latchCasaOperationsConfig(tx)
    const ref = casaDocumentRef("reservations", documentId)
    const snap = await tx.get(ref)
    if (!snap.exists) throw new CasaDataError("invalid-document")
    const current = snap.data() ?? {}
    const from = String(current.status ?? "")
    const date = String(current.date)
    const coordinationDates =
      action === "reschedule" && nextRequest ? [date, nextRequest.date] : [date]
    const dayCoordination = await planCasaReservationDayCoordination(tx, coordinationDates)
    const day = await loadDay(tx, date)
    let occupations = day.occupations.filter((item) => item.reservationId !== documentId)
    const codes = day.codes
    if (action === "note" || action === "assign" || action === "propose") {
      if (!canTransition(from as ReservationStatus, action)) throw new CasaDataError("conflict", "transition")
      const stamp = now.toISOString()
      const patch: Record<string, unknown> = {}
      if (action === "note") {
        const notes = extra?.notes?.trim() ?? ""
        if (notes.length > 280) throw new CasaDataError("invalid-document")
        patch.internalNotes = notes
      }
      if (action === "assign") {
        const tableIds = extra?.tableIds ?? []
        if (tableIds.length === 0 || new Set(tableIds).size !== tableIds.length) throw new CasaDataError("invalid-document")
        const graph = await readCasaOperationsGraph(tx)
        const zoneId = String(current.zoneId ?? "")
        for (const tableId of tableIds) {
          const table = graph.tables.find((item) => item.id === tableId)
          if (!table || table.data.zoneId !== zoneId || !table.data.active) throw new CasaDataError("invalid-document")
        }
        const startMin = clockToMinutes(String(current.start ?? ""))
        const endMin = clockToMinutes(String(current.end ?? ""))
        const busy = day.occupations.some(
          (item) =>
            item.reservationId !== documentId &&
            item.consuming &&
            item.startMin < endMin &&
            startMin < item.endMin &&
            item.tableIds.some((tableId) => tableIds.includes(tableId)),
        )
        if (busy) throw new CasaDataError("unavailable", "overlap")
        patch.tableIds = tableIds
        const moved = day.occupations.map((item) => (item.reservationId === documentId ? { ...item, tableIds } : item))
        writeDay(tx, day.ref, date, codes, moved, stamp)
      }
      if (action === "propose") {
        const proposedDate = extra?.proposedDate ?? ""
        const proposedTime = extra?.proposedTime ?? ""
        const proposedZoneId = extra?.proposedZoneId ?? ""
        requireVisitDate(proposedDate)
        if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(proposedTime)) throw new CasaDataError("invalid-document")
        requireDocumentId(proposedZoneId)
        patch.proposedDate = proposedDate
        patch.proposedTime = proposedTime
        patch.proposedZoneId = proposedZoneId
        patch.status = "reschedule_requested"
      }
      tx.set(ref, {
        ...current,
        ...patch,
        revision: (typeof current.revision === "number" ? current.revision : 1) + 1,
        updatedAt: stamp,
        events: [...(Array.isArray(current.events) ? current.events : []), { type: action, at: stamp }],
      })
      commitCasaReservationDayCoordination(tx, dayCoordination, stamp)
      status = String(patch.status ?? from)
      return
    }
    if (action === "confirm" && from === "rejected") {
      const graph = await readCasaOperationsGraph(tx)
      const request = {
        date: String(current.date ?? ""),
        time: String(current.start ?? ""),
        partySize: typeof current.partySize === "number" ? current.partySize : 0,
        zoneId: String(current.zoneId ?? ""),
      }
      const decision = explainCasaSlot({
        graph,
        occupations: day.occupations,
        request,
        now,
        branchDisabled: true,
        drill: true,
        ignoreReservationId: documentId,
      })
      if (!decision.ok) throw new CasaDataError("unavailable", decision.reason)
      const stamp = now.toISOString()
      const duration = graph.settings?.policies.durationMinutes
      if (!duration) throw new CasaDataError("unconfigured")
      const restored: CasaOccupation = {
        reservationId: documentId,
        tableIds: decision.assignment.tableIds,
        zoneId: request.zoneId,
        date: request.date,
        startMin: decision.assignment.startMin,
        endMin: decision.assignment.endMin,
        covers: request.partySize,
        consuming: true,
        kind: "reservation",
        expiresAt: null,
      }
      writeDay(tx, day.ref, date, codes, [...occupations, restored], stamp)
      tx.set(ref, {
        ...current,
        status: "confirmed",
        tableIds: decision.assignment.tableIds,
        start: minutesToClock(decision.assignment.startMin),
        end: minutesToClock(decision.assignment.endMin),
        revision: (typeof current.revision === "number" ? current.revision : 1) + 1,
        updatedAt: stamp,
        events: [...(Array.isArray(current.events) ? current.events : []), { type: "confirm", at: stamp }],
      })
      commitCasaReservationDayCoordination(tx, dayCoordination, stamp)
      status = "confirmed"
      return
    }
    const next = casaTransition(from as never, action)
    if (!next) {
      if (from === "cancelled" && action === "cancel") {
        status = from
        return
      }
      throw new CasaDataError("conflict", "transition")
    }
    const graph = await readCasaOperationsGraph(tx)
    let patch: Record<string, unknown> = {}
    if (action === "reschedule") {
      if (!nextRequest) throw new CasaDataError("invalid-document")
      const target = await loadDay(tx, nextRequest.date)
      const decision = explainCasaSlot({
        graph,
        occupations: target.occupations,
        request: nextRequest,
        now,
        branchDisabled: true,
        drill: true,
        ignoreReservationId: documentId,
      })
      if (!decision.ok) throw new CasaDataError("unavailable", decision.reason)
      const stamp = now.toISOString()
      const duration = graph.settings?.policies.durationMinutes
      if (!duration) throw new CasaDataError("unconfigured")
      const moved: CasaOccupation = {
        reservationId: documentId,
        tableIds: decision.assignment.tableIds,
        zoneId: nextRequest.zoneId,
        date: nextRequest.date,
        startMin: decision.assignment.startMin,
        endMin: decision.assignment.endMin,
        covers: nextRequest.partySize,
        consuming: casaStatusConsumes(next),
        kind: "reservation",
        expiresAt: null,
      }
      if (nextRequest.date === date) {
        occupations = [...occupations, moved]
        writeDay(tx, day.ref, date, codes, occupations, stamp)
      } else {
        writeDay(tx, day.ref, date, codes, occupations, stamp)
        writeDay(tx, target.ref, nextRequest.date, target.codes, [...target.occupations.filter((item) => item.reservationId !== documentId), moved], stamp)
      }
      patch = {
        date: nextRequest.date,
        start: minutesToClock(decision.assignment.startMin),
        end: minutesToClock(decision.assignment.endMin),
        partySize: nextRequest.partySize,
        zoneId: nextRequest.zoneId,
        zoneName: decision.zoneName,
        tableIds: decision.assignment.tableIds,
        durationMinutes: duration,
      }
      tx.set(ref, {
        ...current,
        ...patch,
        status: next,
        revision: (typeof current.revision === "number" ? current.revision : 1) + 1,
        updatedAt: stamp,
        events: [...(Array.isArray(current.events) ? current.events : []), { type: "rescheduled", at: stamp }],
      })
      commitCasaReservationDayCoordination(tx, dayCoordination, stamp)
      status = next
      return
    }
    const stamp = now.toISOString()
    const consuming = casaStatusConsumes(next)
    if (consuming) {
      const previous = day.occupations.find((item) => item.reservationId === documentId)
      if (previous) occupations = [...occupations, { ...previous, consuming: true, kind: "reservation", expiresAt: null }]
    }
    writeDay(tx, day.ref, date, codes, occupations, stamp)
    tx.set(ref, {
      ...current,
      status: next,
      revision: (typeof current.revision === "number" ? current.revision : 1) + 1,
      updatedAt: stamp,
      events: [...(Array.isArray(current.events) ? current.events : []), { type: action, at: stamp }],
    })
    commitCasaReservationDayCoordination(tx, dayCoordination, stamp)
    status = next
  })
  const noticeKind = action === "confirm" ? "confirmed" : action === "reject" ? "rejected" : action === "cancel" ? "cancelled" : action === "propose" || action === "reschedule" ? "proposal" : null
  if (noticeKind) await notifyCasaReservation(documentId, noticeKind).catch(() => undefined)
  return status
}

async function drillCasaCancel(id: string, now: Date) {
  return applyTransition(id, "cancel", now)
}

async function drillCasaConfirm(id: string, now: Date) {
  return applyTransition(id, "confirm", now)
}

async function drillCasaReschedule(id: string, raw: unknown, now: Date) {
  const change = parseCasaReservationChange(raw)
  const request = { ...change, idempotencyKey: "a".repeat(64) }
  return applyTransition(id, "reschedule", now, request)
}

async function drillCasaRecover(credential: string, now: Date, rateKey: string): Promise<DrillResult> {
  assertCasaDataTarget()
  if (!/^[a-f0-9]{64}$/.test(credential)) {
    await chargeRate("status", rateKey, casaReservationLimits.statusPerHour, now)
    throw new CasaDataError("invalid-document")
  }
  await chargeRate("status", rateKey, casaReservationLimits.statusPerHour, now)
  const prior = await casaDocumentRef("reservationIdempotency", tokenHash(credential)).get()
  if (!prior.exists) throw new CasaDataError("invalid-document")
  const reservationId = String(prior.data()?.reservationId ?? "")
  const reservation = await casaDocumentRef("reservations", requireDocumentId(reservationId)).get()
  if (!reservation.exists) throw new CasaDataError("invalid-document")
  return resultFromExisting(credential, reservationId, reservation.data() ?? {}, prior.data() ?? {}, true)
}

async function drillCasaStatus(token: string, now: Date, rateKey: string) {
  assertCasaDataTarget()
  await chargeRate("status", rateKey, casaReservationLimits.statusPerHour, now)
  if (!/^[a-f0-9]{64}$/.test(token)) throw new CasaDataError("invalid-document")
  const access = await casaDocumentRef("reservationAccess", tokenHash(token)).get()
  if (!access.exists) throw new CasaDataError("invalid-document")
  const reservationId = String(access.data()?.reservationId ?? "")
  const reservation = await casaDocumentRef("reservations", requireDocumentId(reservationId)).get()
  if (!reservation.exists) throw new CasaDataError("invalid-document")
  const data = reservation.data() ?? {}
  return {
    publicCode: String(data.publicCode ?? ""),
    status: String(data.status ?? ""),
    date: String(data.date ?? ""),
    time: String(data.start ?? ""),
    partySize: typeof data.partySize === "number" ? data.partySize : 0,
    zoneName: String(data.zoneName ?? ""),
  }
}

function assertCasaReservationsStayClosed() {
  assertCasaReadyForOperations()
}

function assertLegacyReservationWritesAllowed() {
  if (casaReservationWritesEnabled()) throw new CasaDataError("conflict", "legacy-disabled")
}

async function staffCasaReservation(input: {
  gate: (tx: Transaction) => Promise<void>
  action: CasaReservationAction | "create"
  now: Date
  rateKey: string
  id?: string
  request?: unknown
  extra?: CasaStaffExtra
}) {
  if (casaReservationWritesEnabled()) throw new CasaDataError("conflict", "legacy-disabled")
  if (input.action === "create") return drillCasaReservation(input.request, input.now, input.rateKey, input.gate)
  if (!input.id) throw new CasaDataError("invalid-document")
  const next = input.action === "reschedule" ? { ...parseCasaReservationChange(input.request), idempotencyKey: "b".repeat(64) } : undefined
  return applyTransition(input.id, input.action, input.now, next, input.gate, input.extra)
}

export {
  assertCasaReservationsStayClosed,
  drillCasaAvailability,
  drillCasaCancel,
  drillCasaConfirm,
  drillCasaReschedule,
  drillCasaRecover,
  drillCasaReservation,
  drillCasaStatus,
  staffCasaReservation,
}
export type { CasaOperationsGraph, DrillResult }
