import "server-only"

import { createHash } from "node:crypto"
import { FieldValue, Timestamp } from "firebase-admin/firestore"

import { santiagoParts, todayIsoInSantiago } from "@/lib/reservations/schedule"
import type { ReservationZone } from "@/lib/reservations/types"
import { casaCollectionRef } from "@/server/casa/reservations/parity-firestore"
import { getDb } from "@/server/firebase/firestore"

const reminderMinutes = 30

type NoticeInput = {
  type: string
  reservationId: string
  referenceCode: string
  title: string
  body: string
  key: string
  at?: Date
}

function noticeId(type: string, reservationId: string, key: string) {
  return createHash("sha256").update(`${type}|${reservationId}|${key}`).digest("hex").slice(0, 32)
}

function zoneLabel(_zone: ReservationZone) {
  return "Casa PIÙ"
}

async function putNotice(input: NoticeInput) {
  const id = noticeId(input.type, input.reservationId, input.key)
  const ref = casaCollectionRef("staffNotifications").doc(id)
  try {
    await ref.create({
      type: input.type,
      reservationId: input.reservationId,
      referenceCode: input.referenceCode,
      title: input.title,
      body: input.body,
      at: Timestamp.fromDate(input.at ?? new Date()),
      readBy: [],
    })
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : ""
    if (code !== "6" && code !== "already-exists" && !code.includes("ALREADY_EXISTS")) throw error
  }
}

async function publishCasaReservationNotice(input: {
  action: string
  id: string
  referenceCode: string
  date: string
  time: string
  zone: ReservationZone
  partySize: number
  revision: number
}) {
  const visit = `${input.time} · ${input.partySize} personas · ${zoneLabel(input.zone)}`
  const base = {
    reservationId: input.id,
    referenceCode: input.referenceCode,
    body: visit,
    key: String(input.revision),
  }
  if (input.action === "received") {
    await putNotice({ ...base, type: "created", title: "Nueva reserva", key: "new" })
    return
  }
  if (input.action === "confirm") {
    await putNotice({ ...base, type: "confirmed", title: "Reserva confirmada" })
    return
  }
  if (input.action === "reschedule") {
    await putNotice({ ...base, type: "rescheduled", title: "Reserva reagendada", body: `${input.referenceCode} · ${visit}` })
    return
  }
  if (input.action === "cancel") {
    await putNotice({ ...base, type: "cancelled", title: "Cancelación", body: `${input.referenceCode} · ${visit}` })
    return
  }
  if (input.action === "reject" || input.action === "propose" || input.action === "assign") {
    const title = input.action === "reject" ? "Solicitud rechazada" : input.action === "propose" ? "Cambio propuesto" : "Mesa actualizada"
    await putNotice({ ...base, type: "changed", title, body: `${input.referenceCode} · ${visit}` })
  }
}

async function sweepCasaReservationNotices(now = new Date()) {
  const today = todayIsoInSantiago(now)
  const nowMin = santiagoParts(now).minutes
  const day = await casaCollectionRef("reservations").where("date", "==", today).limit(40).get()
  for (const doc of day.docs) {
    const data = doc.data()
    if (data.status !== "confirmed" || typeof data.preferredTime !== "string") continue
    const [hour, minute] = data.preferredTime.split(":").map(Number)
    const start = hour * 60 + minute
    const until = start - nowMin
    if (until < 0 || until > reminderMinutes) continue
    await putNotice({
      type: "upcoming",
      reservationId: doc.id,
      referenceCode: typeof data.referenceCode === "string" ? data.referenceCode : "",
      title: "Reserva próxima",
      body: `La reserva ${typeof data.referenceCode === "string" ? data.referenceCode : ""} comienza en ${until} minutos.`,
      key: `${today}|${data.preferredTime}`,
      at: now,
    })
  }
}

export { publishCasaReservationNotice, sweepCasaReservationNotices }