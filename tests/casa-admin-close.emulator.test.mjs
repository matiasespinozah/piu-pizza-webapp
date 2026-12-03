import test from "node:test"
import assert from "node:assert/strict"

import { getAuth } from "firebase-admin/auth"

import { CasaAccessError } from "@/lib/casa/access"
import { readCasaDesk } from "@/server/casa/admin/desk"
import { readCasaMetrics } from "@/server/casa/admin/metrics"
import { runCasaCatalog } from "@/server/casa/admin/catalog"
import { readCasaStaffBoard, runCasaStaff } from "@/server/casa/admin/staff"
import { readCasaMenu } from "@/server/casa/catalog/read"
import { verifyCasaIdToken } from "@/server/casa/authorization/identity"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.NODE_ENV, "production")
assert.notEqual(process.env.PIU_CASA_CATALOG_FIXTURE, "on")

const password = "clave-ficticia-1"
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST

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

async function user(uid, email, role) {
  const auth = getAuth(getAdminApp())
  try {
    await auth.deleteUser(uid)
  } catch {
    // La cuenta ficticia todavía no existe.
  }
  await auth.createUser({ uid, email, password, emailVerified: true })
  if (role) await auth.setCustomUserClaims(uid, { role })
}

test("métricas, paginación y publicación usan solo datos de Casa", async () => {
  await resetCasaBranch()
  const db = getDb()
  await db.collection("reservations").doc("marca-restaurant").set({ marker: "restaurant", status: "confirmed" })
  await db.collection("catalog").doc("public").set({ marker: "restaurant" })
  await db.collection("tables").doc("marca-restaurant").set({ marker: "restaurant", seatsMax: 99, active: true })
  await user("closeOwner1", "close.owner@example.test", "superadmin")
  await user("closeCarta01", "close.carta@example.test", null)
  const owner = await signIn("close.owner@example.test")
  const carta = await signIn("close.carta@example.test")
  await runCasaStaff(owner, { action: "grant", uid: "closeCarta01", template: "carta", permissions: [] })
  const reservations = db.collection("branches").doc("casa-piu").collection("reservations")
  for (let index = 0; index < 41; index += 1) {
    const status = index < 3 ? "confirmed" : index === 3 ? "arrived" : index === 4 ? "cancelled" : "pending"
    const partySize = index < 3 ? 2 : index === 3 ? 3 : index === 4 ? 8 : 1
    const start = index < 3 ? "18:00" : index === 3 ? "21:00" : "12:00"
    const date = index < 5 ? "2026-12-03" : `2026-11-${String((index % 27) + 1).padStart(2, "0")}`
    await reservations.doc(`r${String(index).padStart(2, "0")}`).set({
      fixture: true,
      purpose: "test",
      date,
      createdAt: new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString(),
      status,
      partySize,
      publicCode: `CASA-${index}`,
      start,
      durationMinutes: 90,
      customerName: "Prueba",
    })
  }
  await db.collection("branches").doc("casa-piu").collection("tables").doc("mesa-casa").set({ active: true, seatsMax: 4, fixture: true, purpose: "test" })
  const metrics = await readCasaMetrics(owner)
  assert.equal(metrics.reservations, 41)
  assert.equal(metrics.confirmations, 4)
  assert.equal(metrics.cancellations, 1)
  assert.equal(metrics.served, 3)
  assert.equal(metrics.simultaneousOccupancy, 150)
  assert.equal(metrics.rotation, 1)
  await assert.rejects(() => readCasaMetrics(carta), CasaAccessError)
  const first = await readCasaDesk(owner, "reservations")
  const second = await readCasaDesk(owner, "reservations", first.nextCursor)
  const seen = new Set([...first.items, ...second.items].map((item) => item.id))
  assert.equal(first.items.length, 40)
  assert.equal(second.items.length, 1)
  assert.equal(second.nextCursor, null)
  assert.equal(seen.size, 41)
  const categoryId = await runCasaCatalog(carta, { action: "category-create", name: "Publicada", description: "", sortOrder: 1 })
  await runCasaCatalog(carta, {
    action: "product-create",
    name: "Plato publicado",
    description: "Sale en la carta de Casa",
    priceClp: 2500,
    categoryId,
    availability: "available",
    isFeatured: false,
    isVisible: true,
    sortOrder: 1,
  })
  await runCasaCatalog(carta, { action: "publish" })
  const menu = await readCasaMenu()
  assert.equal(menu.source, "emulator")
  assert.equal(menu.products.some((item) => item.name === "Plato publicado" && item.priceClp === 2500), true)
  assert.equal(menu.products.some((item) => item.name === "Prueba alfa"), false)
  assert.equal((await db.collection("catalog").doc("public").get()).data().marker, "restaurant")
  assert.equal((await db.collection("reservations").doc("marca-restaurant").get()).data().marker, "restaurant")
  assert.equal((await db.collection("tables").doc("marca-restaurant").get()).data().seatsMax, 99)
})

test("la etiqueta de cada trabajador sale de su claim", async () => {
  await resetCasaBranch()
  const db = getDb()
  await db.collection("staff").doc("closeGuest01").set({ marker: "restaurant", role: "mesero", status: "active" })
  await db.collection("staff").doc("closeAdmin01").set({ marker: "restaurant", role: "mesero", status: "active" })
  await db.collection("staff").doc("closeHalt001").set({ marker: "restaurant", role: "admin", status: "suspended" })
  await user("closeOwner1", "close.owner@example.test", "superadmin")
  await user("closeGuest01", "close.guest@example.test", null)
  await user("closeAdmin01", "close.admin@example.test", "admin")
  await user("closeHalt001", "close.halt@example.test", "admin")
  const auth = getAuth(getAdminApp())
  await user("closeStop001", "close.stop@example.test", "admin")
  await auth.updateUser("closeStop001", { disabled: true })
  await db.collection("staff").doc("closeStop001").set({ marker: "restaurant", role: "admin", status: "active" })
  const owner = await signIn("close.owner@example.test")
  await runCasaStaff(owner, { action: "grant", uid: "closeGuest01", template: "lectura", permissions: [] })
  await runCasaStaff(owner, { action: "grant", uid: "closeAdmin01", template: "lectura", permissions: [] })
  await runCasaStaff(owner, { action: "grant", uid: "closeHalt001", template: "lectura", permissions: [] })
  await runCasaStaff(owner, { action: "grant", uid: "closeStop001", template: "lectura", permissions: [] })
  const board = await readCasaStaffBoard(owner)
  const guest = board.members.find((item) => item.uid === "closeGuest01")
  const admin = board.members.find((item) => item.uid === "closeAdmin01")
  const halted = board.members.find((item) => item.uid === "closeHalt001")
  const stopped = board.members.find((item) => item.uid === "closeStop001")
  assert.deepEqual(guest.labels, ["Casa"])
  assert.deepEqual(admin.labels, ["Casa", "Restaurant"])
  assert.deepEqual(halted.labels, ["Casa"])
  assert.deepEqual(stopped.labels, ["Casa"])
  assert.deepEqual(board.viewer.labels, ["Casa", "Restaurant"])
  assert.equal((await db.collection("staff").doc("closeGuest01").get()).data().role, "mesero")
  assert.equal((await db.collection("staff").doc("closeHalt001").get()).data().status, "suspended")
  assert.equal((await db.collection("staff").doc("closeStop001").get()).data().status, "active")
  assert.equal((await getAuth(getAdminApp()).getUser("closeGuest01")).customClaims ?? null, null)
})
