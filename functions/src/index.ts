import { initializeApp } from "firebase-admin/app"
import { getFirestore, type Firestore } from "firebase-admin/firestore"
import { defineSecret, defineString } from "firebase-functions/params"
import { onSchedule } from "firebase-functions/v2/scheduler"
import { google } from "googleapis"

import { collections } from "@/lib/firebase/model"
import {
  mailActivationSince,
  mailDeliveryMode,
  mailJobFromRecord,
  recoverable,
  recoverReservationMail,
  type MailJob,
  type MailStore,
  type ReservationMailSnapshot,
} from "@/lib/reservations/mail/dispatch"
import type { MailKind } from "@/lib/reservations/mail/render"
import { mailLinks, resendTransport } from "@/lib/reservations/mail/resend"
import { storedReservationEmail } from "@/lib/reservations/email"
import { unwrapTrackingSecret } from "@/lib/reservations/tracking"
import type { ReservationStatus, ReservationZone } from "@/lib/reservations/types"

import type { BackupDatabase } from "../../src/lib/reservations/backup-source"
import { backupDriveClient, type GoogleDriveApi } from "../../src/lib/reservations/backup-drive-client"
import { readVenueArchive } from "../../src/lib/reservations/backup-archive"
import { runHourlyBackups } from "../../src/lib/reservations/backup-hourly"
import { backupDriveId, backupServiceAccount } from "../../src/lib/reservations/backup-drive"

const resendApiKey = defineSecret("RESEND_API_KEY")
const reservationEmails = defineString("PIU_RESERVATION_EMAILS", { default: "off" })
const reservationEmailFrom = defineString("PIU_RESERVATION_EMAIL_FROM", {
  default: "PIÙ Pizza & Dolce <reservas@piupizzas.cl>",
})
const reservationEmailsSince = defineString("PIU_RESERVATION_EMAILS_SINCE", { default: "" })
const publicSiteUrl = defineString("PIU_PUBLIC_SITE_URL", { default: "https://piupizzas.cl" })
const restaurantHistoricalFolderId = defineString("PIU_BACKUP_RESTAURANT_HISTORICAL_FOLDER_ID", {
  default: "1QxmigwU1laUwbBtuPBUqK8pxjTWf5RlC",
})
const casaBackupFolderId = defineString("PIU_BACKUP_CASA_FOLDER_ID", {
  default: "1J-dpcUZXvxnNmYtmc5C76e-9nxrhBEMc",
})
const casaProduction = defineString("PIU_CASA_PRODUCTION", { default: "off" })

const restaurantHistoryLock = { busy: false }
const casaBackupLock = { busy: false }

initializeApp()

function googleDrive() {
  const auth = new google.auth.GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/drive"],
  })
  return google.drive({ version: "v3", auth }) as unknown as GoogleDriveApi
}

function cloudDrive(parentFolderId = backupDriveId) {
  return backupDriveClient(googleDrive(), parentFolderId)
}

const reservationBackup = onSchedule(
  {
    schedule: "every 1 hours",
    timeZone: "America/Santiago",
    region: "us-central1",
    serviceAccount: backupServiceAccount,
    memory: "512MiB",
    timeoutSeconds: 120,
    minInstances: 0,
    maxInstances: 1,
    concurrency: 1,
    retryCount: 0,
  },
  async () => {
    const closedDrive = {
      async list() {
        throw new Error("drive_closed")
      },
      async create() {
        throw new Error("drive_closed")
      },
      async update() {
        throw new Error("drive_closed")
      },
      async download() {
        throw new Error("drive_closed")
      },
    }
    const db = getFirestore()
    const restaurantHistorical = restaurantHistoricalFolderId.value().trim()
    const casaFolder = casaBackupFolderId.value().trim()
    process.env.PIU_CASA_PRODUCTION = casaProduction.value()
    const casaBackupOn = casaProduction.value().trim().toLowerCase() === "on"
    const result = await runHourlyBackups({
      db: db as unknown as BackupDatabase,
      drive: cloudDrive(),
      restaurantHistory: restaurantHistorical
        ? {
            folderId: restaurantHistorical,
            drive: cloudDrive(restaurantHistorical),
            read: () =>
              readVenueArchive(async (cursor) => {
                let query = db.collection("reservations").orderBy("__name__").limit(200)
                if (cursor) query = query.startAfter(cursor)
                const snap = await query.get()
                return { size: snap.size, docs: snap.docs }
              }, "restaurant"),
            lock: restaurantHistoryLock,
          }
        : { folderId: "", drive: closedDrive, read: async () => ({ complete: false }), lock: restaurantHistoryLock },
      casa: casaBackupOn && casaFolder
        ? {
            folderId: casaFolder,
            drive: cloudDrive(casaFolder),
            read: () =>
              readVenueArchive(async (cursor) => {
                let query = db.collection("branches").doc("casa-piu").collection("reservations").orderBy("__name__").limit(200)
                if (cursor) query = query.startAfter(cursor)
                const snap = await query.get()
                return { size: snap.size, docs: snap.docs }
              }, "casa"),
            lock: casaBackupLock,
          }
        : { folderId: "", drive: closedDrive, read: async () => ({ complete: false }), lock: casaBackupLock },
    })
    if (!result.operational.ok) throw new Error(`reservation_backup_failed:${result.operational.alert}`)
    if (!result.restaurantHistory.ok && result.restaurantHistory.alert !== "folder_pending") {
      console.error(
        JSON.stringify({
          event: "backup_archive",
          venue: "restaurant",
          ok: false,
          alert: result.restaurantHistory.alert,
        }),
      )
    }
    if (!result.casa.ok && result.casa.alert !== "folder_pending" && result.casa.alert !== "casa_closed") {
      console.error(JSON.stringify({ event: "backup_archive", venue: "casa", ok: false, alert: result.casa.alert }))
    }
  },
)

function reservationStatus(value: unknown): ReservationStatus | null {
  if (
    value === "pending" ||
    value === "confirmed" ||
    value === "rejected" ||
    value === "reschedule_requested" ||
    value === "cancelled" ||
    value === "arrived" ||
    value === "completed"
  ) {
    return value
  }
  return null
}

function reservationZone(value: unknown): ReservationZone | null {
  return value === "salon" || value === "terrace" ? value : null
}

function mailStore(db: Firestore): MailStore {
  const col = db.collection(collections.reservationMail)
  return {
    async read(id) {
      const snap = await col.doc(id).get()
      return snap.exists ? mailJobFromRecord(snap.data() as Record<string, unknown> | undefined) : null
    },
    async insert(id, job) {
      try {
        const now = new Date().toISOString()
        await col.doc(id).create({ ...job, createdAt: job.createdAt ?? now, updatedAt: now })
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
        const current = snap.exists ? mailJobFromRecord(snap.data() as Record<string, unknown> | undefined) : null
        const next = change(current)
        if (!next) return current
        const updatedAt = new Date().toISOString()
        tx.set(ref, { ...next, createdAt: next.createdAt ?? current?.createdAt ?? updatedAt, updatedAt }, { merge: true })
        return next
      })
    },
    async listDue(now, limit) {
      const capped = Math.min(Math.max(limit, 1), 20)
      const [queued, failed, sending] = await Promise.all([
        col.where("status", "==", "queued").limit(capped).get(),
        col.where("status", "==", "failed").limit(capped).get(),
        col.where("status", "==", "sending").limit(capped).get(),
      ])
      const items: Array<{ id: string; job: MailJob }> = []
      for (const doc of [...queued.docs, ...failed.docs, ...sending.docs]) {
        const job = mailJobFromRecord(doc.data() as Record<string, unknown>)
        if (!job || !recoverable(job, now)) continue
        items.push({ id: doc.id, job })
        if (items.length >= capped) break
      }
      return items
    },
  }
}

async function loadSnapshot(db: Firestore, reservationId: string, kind: MailKind): Promise<ReservationMailSnapshot> {
  const empty: ReservationMailSnapshot = {
    saved: false,
    reservationId,
    kind,
    status: null,
    email: null,
    customerName: "",
    referenceCode: "",
    date: "",
    time: "",
    partySize: 0,
    zone: null,
    tableLabel: null,
    trackingToken: null,
  }
  const snap = await db.collection(collections.reservations).doc(reservationId).get()
  if (!snap.exists) return empty
  const data = snap.data() ?? {}
  const trackingId = typeof data.trackingId === "string" ? data.trackingId : ""
  let trackingToken: string | null = null
  if (trackingId) {
    const access = await db.collection(collections.reservationAccess).doc(trackingId).get()
    const wrapped = access.get("wrapped")
    if (access.exists && access.get("revokedAt") == null && typeof wrapped === "string") {
      trackingToken = unwrapTrackingSecret(wrapped, reservationId)
    }
  }
  return {
    saved: true,
    reservationId,
    kind,
    status: reservationStatus(data.status),
    email: storedReservationEmail(data.customerEmail),
    customerName: typeof data.customerName === "string" ? data.customerName : "",
    referenceCode: typeof data.referenceCode === "string" ? data.referenceCode : "",
    date: typeof data.date === "string" ? data.date : "",
    time: typeof data.preferredTime === "string" ? data.preferredTime : "",
    partySize: typeof data.partySize === "number" ? data.partySize : 0,
    zone: reservationZone(data.preferredZone),
    tableLabel: typeof data.tableLabel === "string" ? data.tableLabel : null,
    trackingToken,
  }
}

const reservationMailRecover = onSchedule(
  {
    schedule: "every 5 minutes",
    timeZone: "America/Santiago",
    region: "us-central1",
    memory: "256MiB",
    timeoutSeconds: 60,
    minInstances: 0,
    maxInstances: 1,
    concurrency: 1,
    retryCount: 0,
    secrets: [resendApiKey],
  },
  async () => {
    const env = {
      RESEND_API_KEY: resendApiKey.value(),
      PIU_RESERVATION_EMAILS: reservationEmails.value(),
      PIU_RESERVATION_EMAIL_FROM: reservationEmailFrom.value(),
      PIU_RESERVATION_EMAILS_SINCE: reservationEmailsSince.value(),
      PIU_PUBLIC_SITE_URL: publicSiteUrl.value(),
    }
    const mode = mailDeliveryMode(env)
    const since = mailActivationSince(env)
    if (mode !== "ready" || !since) return
    const db = getFirestore()
    await recoverReservationMail(
      mailStore(db),
      (reservationId, kind) => loadSnapshot(db, reservationId, kind),
      resendTransport(env),
      mode,
      mailLinks(env),
      { since },
    )
  },
)

export { reservationBackup, reservationMailRecover }
