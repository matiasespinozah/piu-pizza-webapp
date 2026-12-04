import test from "node:test"
import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"

import { getAuth } from "firebase-admin/auth"

import { CasaAccessError } from "@/lib/casa/access"
import { CasaDataError } from "@/lib/casa/errors"
import { casaReservationLimits, claimCasaReference, formatCasaReference } from "@/lib/casa/reservations"
import { verifyCasaIdToken, verifyCasaSessionCookie } from "@/server/casa/authorization/identity"
import {
  bindCasaSessionHandle,
  isCasaSessionHandleRevoked,
  isCasaSessionRevoked,
  newCasaSessionHandle,
  revokeCasaSessionCookie,
  revokeCasaSessionHandle,
} from "@/server/casa/authorization/session-gate"
import { grantCasaMembership, suspendCasaMembership } from "@/server/casa/authorization/service"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"
import { drillCasaReservation, drillCasaStatus } from "@/server/casa/reservations/service"
import { hashTrackingSecret } from "@/lib/reservations/tracking"
import { readPublicStatus } from "@/server/reservations/tracking"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")

const password = "clave-ficticia-1"
const now = new Date("2031-05-10T15:00:00.000Z")
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST

function key(label) {
  return createHash("sha256").update(String(label)).digest("hex")
}

function openDay() {
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

function request(label, date, time) {
  return {
    idempotencyKey: key(label),
    date,
    time,
    partySize: 2,
    zoneId: "prueba-zona",
    customerName: "Ana Prueba",
    customerPhone: "+56911111111",
    customerEmail: "",
    notes: "",
  }
}

async function signIn(email) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const body = await response.json()
  assert.equal(response.ok, true, JSON.stringify(body))
  return verifyCasaIdToken(body.idToken)
}

test("sesiones, permisos, códigos y tokens cruzados", async () => {
  await resetCasaBranch()
  const auth = getAuth(getAdminApp())
  const db = getDb()
  for (const uid of ["secOwner01", "secGuest01", "secMesero01"]) {
    try {
      await auth.deleteUser(uid)
    } catch {
      // La cuenta ficticia todavía no existe.
    }
  }
  await auth.createUser({ uid: "secOwner01", email: "sec.owner@example.test", password, emailVerified: true })
  await auth.setCustomUserClaims("secOwner01", { role: "superadmin" })
  await auth.createUser({ uid: "secGuest01", email: "sec.guest@example.test", password, emailVerified: true })
  await auth.createUser({ uid: "secMesero01", email: "sec.mesero@example.test", password, emailVerified: true })
  await auth.setCustomUserClaims("secMesero01", { role: "mesero" })

  const owner = await signIn("sec.owner@example.test")
  const idToken = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "sec.owner@example.test", password, returnSecureToken: true }),
  }).then((r) => r.json())
  const cookie = await auth.createSessionCookie(idToken.idToken, { expiresIn: 60 * 60 * 1000 })
  const decoded = await auth.verifySessionCookie(cookie, true)
  const staleHandle = newCasaSessionHandle()
  await bindCasaSessionHandle(staleHandle, decoded.uid, cookie)
  await revokeCasaSessionCookie(cookie, decoded.uid, staleHandle)
  assert.equal(await isCasaSessionRevoked(cookie), true)
  assert.equal(await isCasaSessionHandleRevoked(staleHandle), true)
  await assert.rejects(
    () => verifyCasaSessionCookie(cookie, staleHandle),
    (error) => error instanceof CasaAccessError && error.code === "revoked-session",
  )
  await assert.rejects(() => verifyCasaSessionCookie(cookie), (error) => error instanceof CasaAccessError && error.code === "revoked-session")
  const freshHandle = newCasaSessionHandle()
  await bindCasaSessionHandle(freshHandle, decoded.uid, cookie)
  await verifyCasaSessionCookie(cookie, freshHandle)
  const forgedHandle = newCasaSessionHandle()
  await assert.rejects(
    () => verifyCasaSessionCookie(cookie, forgedHandle),
    (error) => error instanceof CasaAccessError && error.code === "invalid-session",
  )
  await revokeCasaSessionHandle(staleHandle, decoded.uid)
  await assert.rejects(
    () => verifyCasaSessionCookie(cookie, staleHandle),
    (error) => error instanceof CasaAccessError && error.code === "revoked-session",
  )
  await verifyCasaSessionCookie(cookie, freshHandle)
  const freshToken = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "sec.owner@example.test", password, returnSecureToken: true }),
  }).then((r) => r.json())
  await verifyCasaIdToken(freshToken.idToken)

  const meseroSign = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "sec.mesero@example.test", password, returnSecureToken: true }),
  }).then((r) => r.json())
  const meseroCookie = await auth.createSessionCookie(meseroSign.idToken, { expiresIn: 60 * 60 * 1000 })
  const meseroHandle = newCasaSessionHandle()
  await bindCasaSessionHandle(meseroHandle, "secMesero01", meseroCookie)
  await auth.updateUser("secMesero01", { disabled: true })
  await assert.rejects(() => verifyCasaSessionCookie(meseroCookie, meseroHandle), (error) => error instanceof CasaAccessError)

  await grantCasaMembership(owner, { uid: "secGuest01", template: "lectura", permissions: [] })
  const guestSign = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "sec.guest@example.test", password, returnSecureToken: true }),
  }).then((r) => r.json())
  const guestCookie = await auth.createSessionCookie(guestSign.idToken, { expiresIn: 60 * 60 * 1000 })
  const guestHandle = newCasaSessionHandle()
  await bindCasaSessionHandle(guestHandle, "secGuest01", guestCookie)
  await verifyCasaSessionCookie(guestCookie, guestHandle)
  const membership = await db.collection("branches").doc("casa-piu").collection("memberships").doc("secGuest01").get()
  await suspendCasaMembership(owner, "secGuest01", membership.data().revision)
  await assert.rejects(
    () => verifyCasaSessionCookie(guestCookie, guestHandle),
    (error) => error instanceof CasaAccessError && error.code === "membership-suspended",
  )

  const { createCasaTable, createCasaZone, saveCasaOperationsSettings } = await import("@/server/casa/operations/service")
  const { closedCasaDay } = await import("@/lib/casa/operations")
  const window = openDay()
  await createCasaZone("prueba-zona", { name: "Prueba", description: null, sortOrder: 1, status: "active", onlineReservable: true })
  await createCasaTable("mesa-a", {
    zoneId: "prueba-zona",
    label: "A",
    seatsMin: 1,
    seatsMax: 4,
    active: true,
    onlineReservable: true,
    combinable: false,
    sortOrder: 1,
    notes: "",
  })
  await saveCasaOperationsSettings({
    timeZone: "America/Santiago",
    configured: true,
    availability: "ready",
    week: { mon: window, tue: window, wed: window, thu: window, fri: window, sat: window, sun: closedCasaDay() },
    policies: { minLeadMinutes: 0, maxLeadDays: 30, durationMinutes: 60, slotMinutes: 30, minParty: 1, maxParty: 4, toleranceMinutes: 15, confirmation: "manual" },
    capacity: { operationalCovers: 4, onlineCovers: 4, walkInCovers: 0 },
  })

  assert.equal(formatCasaReference(42), "CASA-0042")
  assert.equal(formatCasaReference(10042), "CASA-10042")
  assert.equal(claimCasaReference(new Set(["CASA-0042"]), () => 10042), "CASA-10042")

  const created = await drillCasaReservation(request("seg", "2031-05-10", "18:00"), now, "seg-rate")
  const restaurantToken = randomBytes(32).toString("hex")
  await db.collection("reservationAccess").doc(hashTrackingSecret(restaurantToken)).set({ reservationId: "restaurant-only" })
  await assert.rejects(() => drillCasaStatus(restaurantToken, now, "r-token"), (error) => error instanceof CasaDataError)
  await assert.rejects(() => readPublicStatus(created.token, "127.0.0.1"), (error) => error?.name === "ReservationError")
  const casaView = await drillCasaStatus(created.token, now, "seg-status")
  assert.equal(casaView.publicCode, created.publicCode)
  assert.equal((await db.collection("reservations").doc(created.id).get()).exists, false)
})

test("el tope técnico del documento del día sigue en 80", () => {
  assert.equal(casaReservationLimits.occupationsPerDay, 80)
})