import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { getAuth } from "firebase-admin/auth"

import { CasaAccessError } from "@/lib/casa/access"
import { santiagoParts } from "@/lib/casa/time"
import { notifyCasaInvitation, notifyCasaReservation, listCasaNotices, deliverJob } from "@/server/casa/notifications/outbox"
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
  assert.equal(first.includes("sent"), true)
  assert.equal(second.includes("duplicate"), true)
  const mail = await db.collection("branches").doc("casa-piu").collection("reservationMail").limit(10).get()
  const email = mail.docs.find((item) => item.get("channel") === "email")
  const whatsapp = mail.docs.find((item) => item.get("channel") === "whatsapp")
  assert.equal(email.get("recipient"), "ana.casa@example.test")
  assert.equal(email.get("manual"), false)
  assert.match(email.get("text"), /Casa Più/)
  assert.match(email.get("html"), /15 minutos/)
  assert.match(email.get("text"), /56927214013/)
  const internal = (await db.collection("branches").doc("casa-piu").collection("staffNotifications").where("kind", "==", "confirmed").limit(1).get()).docs[0]
  assert.match(internal.get("body"), /CASA-1001/)
  assert.equal(String(internal.get("body")).includes("ana.casa@"), false)
  assert.match(email.get("text"), /\/casa\/reservas\/estado/)
  assert.equal(email.get("text").includes("56928873619"), false)
  assert.equal(whatsapp.get("manual"), false)
  assert.match(whatsapp.get("providerId"), /^simulado:/)
  const invite = await notifyCasaInvitation("equipo.casa@example.test", "a".repeat(64))
  assert.equal(invite, "sent")
  const inviteMail = mail.docs
  const storedInvite = (await db.collection("branches").doc("casa-piu").collection("reservationMail").where("kind", "==", "invitation").limit(1).get()).docs[0]
  assert.match(storedInvite.get("text"), /Casa Più/)
  assert.match(storedInvite.get("text"), /\/casa-admin\/login/)
  assert.equal(storedInvite.get("recipient"), "equipo.casa@example.test")
  void inviteMail
  const retryId = "b".repeat(40)
  await db.collection("branches").doc("casa-piu").collection("reservationMail").doc(retryId).set({
    status: "failed",
    attempts: 1,
    nextAttemptAt: "2020-01-01T00:00:00.000Z",
    recipient: "ana.casa@example.test",
    subject: "Casa Più",
    text: "Casa Più",
    channel: "email",
    kind: "confirmed",
  })
  let calls = 0
  const flaky = async () => {
    calls += 1
    if (calls === 1) throw new Error("proveedor simulado")
    return { id: "simulado:reintento" }
  }
  assert.equal(await deliverJob(retryId, flaky), "failed")
  assert.equal(await deliverJob(retryId, flaky, new Date(Date.now() + 120_000)), "sent")
  assert.equal((await db.collection("branches").doc("casa-piu").collection("reservationMail").doc(retryId).get()).get("providerId"), "simulado:reintento")
  const notices = await listCasaNotices(owner)
  assert.equal(notices.some((item) => item.title.includes("Casa Più")), true)
  await assert.rejects(() => listCasaNotices(carta), CasaAccessError)
  assert.equal((await db.collection("reservationMail").doc("marca-restaurant").get()).data().marker, "restaurant")
  assert.equal((await db.collection("staffNotifications").doc("marca-restaurant").get()).data().marker, "restaurant")
  const bubble = readFileSync(new URL("../src/components/features/layout/floating-whatsapp.tsx", import.meta.url), "utf8")
  assert.match(bubble, /whatsappVenues/)
  assert.equal(bubble.includes("56927214013"), false)
  assert.equal(bubble.includes("56928873619"), false)
})
