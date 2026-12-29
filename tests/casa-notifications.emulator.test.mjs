import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { getAuth } from "firebase-admin/auth"

import { CasaAccessError } from "@/lib/casa/access"
import { casaReservationMailDocumentId } from "@/lib/casa/mail/dispatch"
import { santiagoParts } from "@/lib/casa/time"
import { notifyCasaInvitation, notifyCasaReservation, listCasaNotices } from "@/server/casa/notifications/outbox"
import { verifyCasaIdToken } from "@/server/casa/authorization/identity"
import { grantCasaMembership } from "@/server/casa/authorization/service"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")

const password = "clave-ficticia-1"
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST

async function signIn(email) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const body = await response.json()
  assert.equal(response.ok, true)
  return verifyCasaIdToken(body.idToken)
}

test("los avisos de Casa no salen de su árbol ni usan el WhatsApp de Restaurant", async () => {
  await resetCasaBranch()
  const db = getDb()
  await db.collection("reservationMail").doc("marca-restaurant").set({ marker: "restaurant" })
  await db.collection("staffNotifications").doc("marca-restaurant").set({ marker: "restaurant" })
  const auth = getAuth(getAdminApp())
  for (const [uid, email, role] of [
    ["noteOwner01", "note.owner@example.test", "superadmin"],
    ["noteCarta01", "note.carta@example.test", null],
  ]) {
    try {
      await auth.deleteUser(uid)
    } catch {
      // La cuenta ficticia todavía no existe.
    }
    await auth.createUser({ uid, email, password, emailVerified: true })
    if (role) await auth.setCustomUserClaims(uid, { role })
  }
  const owner = await signIn("note.owner@example.test")
  const carta = await signIn("note.carta@example.test")
  await grantCasaMembership(owner, { uid: "noteCarta01", template: "carta", permissions: [] })
  const today = santiagoParts(new Date())
  const soon = `${String(Math.floor(((today.minutes + 10) % (24 * 60)) / 60)).padStart(2, "0")}:${String((today.minutes + 10) % 60).padStart(2, "0")}`
  await db.collection("branches").doc("casa-piu").collection("reservations").doc("reserva-casa").set({
    fixture: true,
    purpose: "test",
    publicCode: "CASA-1001",
    customerName: "Ana Prueba",
    customerEmail: "ana.casa@example.test",
    customerPhone: "+56 9 1111 2222",
    date: today.iso,
    start: soon,
    partySize: 2,
    zoneName: "Sala",
    status: "confirmed",
    revision: 2,
  })
  const first = await notifyCasaReservation("reserva-casa", "confirmed")
  const second = await notifyCasaReservation("reserva-casa", "confirmed")
  assert.equal(first.includes("held"), true)
  assert.equal(second.includes("duplicate"), true)
  const mail = await db.collection("branches").doc("casa-piu").collection("reservationMail").limit(10).get()
  const emailDoc = mail.docs.find((item) => item.id === casaReservationMailDocumentId("reserva-casa", "confirmed", 2))
  assert.equal(emailDoc.get("channel"), "email")
  assert.equal(emailDoc.get("kind"), "confirmed")
  assert.equal(emailDoc.get("status"), "queued")
  assert.equal(mail.docs.some((item) => item.get("channel") === "whatsapp"), false)
  const internal = (await db.collection("branches").doc("casa-piu").collection("staffNotifications").where("kind", "==", "confirmed").limit(1).get()).docs[0]
  assert.match(internal.get("body"), /CASA-1001/)
  assert.equal(String(internal.get("body")).includes("ana.casa@"), false)
  const invite = await notifyCasaInvitation("equipo.casa@example.test", "a".repeat(64))
  assert.equal(invite, "held")
  const storedInvite = (await db.collection("branches").doc("casa-piu").collection("reservationMail").where("kind", "==", "invitation").limit(1).get()).docs[0]
  assert.match(storedInvite.id, /^invitation_/)
  assert.equal(storedInvite.get("status"), "queued")
  const notices = await listCasaNotices(owner)
  assert.equal(notices.some((item) => item.title.includes("Casa Più") || item.title.includes("confirmada")), true)
  await assert.rejects(() => listCasaNotices(carta), CasaAccessError)
  assert.equal((await db.collection("reservationMail").doc("marca-restaurant").get()).data().marker, "restaurant")
  assert.equal((await db.collection("staffNotifications").doc("marca-restaurant").get()).data().marker, "restaurant")
  const bubble = readFileSync(new URL("../src/components/features/layout/floating-whatsapp.tsx", import.meta.url), "utf8")
  assert.match(bubble, /whatsappVenues/)
  assert.match(readFileSync(new URL("../src/components/features/layout/public-floating-whatsapp.tsx", import.meta.url), "utf8"), /publicWhatsappVenues/)
  assert.equal(bubble.includes("56927214013"), false)
  assert.equal(bubble.includes("56928873619"), false)
})