import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"

import { getAuth } from "firebase-admin/auth"

import { CasaAccessError } from "@/lib/casa/access"
import { CasaDataError } from "@/lib/casa/errors"
import { closedCasaDay } from "@/lib/casa/operations"
import { runCasaDesk } from "@/server/casa/admin/desk"
import { grantCasaMembership, revokeCasaMembership } from "@/server/casa/authorization/service"
import { verifyCasaIdToken } from "@/server/casa/authorization/identity"
import { commitCasaOperations } from "@/server/casa/operations/service"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")

const password = "clave-ficticia-1"
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST

function day(open) {
  if (!open) return closedCasaDay()
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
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

test("el escritorio de Casa opera, niega y no toca Restaurant", async () => {
  await resetCasaBranch()
  const db = getDb()
  await db.collection("reservations").doc("marca-restaurant").set({ marker: "restaurant" })
  const auth = getAuth(getAdminApp())
  for (const [uid, email, role] of [
    ["deskOwner01", "desk.owner@example.test", "superadmin"],
    ["deskAdmin01", "desk.admin@example.test", null],
    ["deskCarta01", "desk.carta@example.test", null],
  ]) {
    try {
      await auth.deleteUser(uid)
    } catch {
      // La cuenta ficticia todavía no existe.
    }
    await auth.createUser({ uid, email, password, emailVerified: true })
    if (role) await auth.setCustomUserClaims(uid, { role })
  }
  const owner = await signIn("desk.owner@example.test")
  const admin = await signIn("desk.admin@example.test")
  const carta = await signIn("desk.carta@example.test")
  const granted = await grantCasaMembership(owner, { uid: "deskAdmin01", template: "administrador" })
  await grantCasaMembership(owner, { uid: "deskCarta01", template: "carta" })
  await commitCasaOperations({
    zones: [{ id: "sala-prueba", input: { name: "Sala", description: null, sortOrder: 1, status: "active", onlineReservable: true } }],
    tables: [{ id: "mesa-prueba", input: { zoneId: "sala-prueba", label: "Mesa 1", seatsMin: 1, seatsMax: 4, active: true, onlineReservable: true, combinable: true, sortOrder: 1, notes: "" } }],
    combinations: [],
    exceptions: [],
    blocks: [],
    settings: {
      timeZone: "America/Santiago",
      configured: true,
      availability: "ready",
      week: { mon: day(false), tue: day(true), wed: day(false), thu: day(false), fri: day(false), sat: day(false), sun: day(false) },
      policies: { minLeadMinutes: 0, maxLeadDays: 60, durationMinutes: 90, slotMinutes: 30, minParty: 1, maxParty: 8, toleranceMinutes: 15, confirmation: "manual" },
      capacity: { operationalCovers: 4, onlineCovers: 2, walkInCovers: 2 },
    },
  })
  const request = {
    date: "2026-12-08",
    time: "18:00",
    partySize: 2,
    zoneId: "sala-prueba",
    customerName: "Ana Prueba",
    customerPhone: "987654321",
    customerEmail: "",
    notes: "",
  }
  const created = await runCasaDesk(admin, { action: "create", request })
  const id = created.id
  await runCasaDesk(admin, { action: "note", id, notes: "Cumpleaños" })
  await runCasaDesk(admin, { action: "assign", id, tableIds: ["mesa-prueba"] })
  await runCasaDesk(admin, { action: "propose", id, proposedDate: "2026-12-08", proposedTime: "18:30", proposedZoneId: "sala-prueba" })
  await assert.rejects(() => runCasaDesk(carta, { action: "confirm", id }), CasaAccessError)
  await runCasaDesk(admin, { action: "reject", id })
  const second = await runCasaDesk(admin, { action: "create", request: { ...request, customerName: "Luis Prueba" } })
  await assert.rejects(() => runCasaDesk(admin, { action: "confirm", id }), CasaDataError)
  await runCasaDesk(admin, { action: "confirm", id: second.id })
  await revokeCasaMembership(owner, "deskAdmin01", granted.revision)
  await assert.rejects(() => runCasaDesk(admin, { action: "cancel", id: second.id }), CasaAccessError)
  const restored = await grantCasaMembership(owner, { uid: "deskAdmin01", template: "administrador" })
  await Promise.allSettled([
    revokeCasaMembership(owner, "deskAdmin01", restored.revision),
    runCasaDesk(admin, { action: "note", id: second.id, notes: "simultánea" }),
  ])
  await assert.rejects(() => runCasaDesk(admin, { action: "note", id: second.id, notes: "después" }), CasaAccessError)
  const kept = await db.collection("branches").doc("casa-piu").collection("reservations").doc(second.id).get()
  assert.equal(kept.data()?.status, "confirmed")
  assert.equal((await db.collection("reservations").doc("marca-restaurant").get()).data()?.marker, "restaurant")
  assert.equal(randomBytes(1).length, 1)
})
