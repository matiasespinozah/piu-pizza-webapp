import test from "node:test"
import assert from "node:assert/strict"

import { getAuth } from "firebase-admin/auth"

import { CasaAccessError } from "@/lib/casa/access"
import { readCasaMenu } from "@/server/casa/catalog/read"
import { runCasaCatalog } from "@/server/casa/admin/catalog"
import { runCasaStaff } from "@/server/casa/admin/staff"
import { verifyCasaIdToken } from "@/server/casa/authorization/identity"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "", /^(127\.0\.0\.1|localhost):\d+$/)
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
  assert.equal(response.ok, true, JSON.stringify(body))
  return verifyCasaIdToken(body.idToken)
}

test("la carta y el personal de Casa no tocan Restaurant", async () => {
  await resetCasaBranch()
  const db = getDb()
  const auth = getAuth(getAdminApp())
  await db.collection("products").doc("marca-restaurant").set({ marker: "restaurant", priceClp: 16900 })
  await db.collection("categories").doc("marca-restaurant").set({ marker: "restaurant" })
  await db.collection("catalog").doc("public").set({ marker: "restaurant" })
  await db.collection("staff").doc("modGuest01").set({ marker: "restaurant", role: "mesero" })
  await db.collection("invitations").doc("marca-restaurant").set({ marker: "restaurant" })
  for (const [uid, email, role] of [
    ["modOwner01", "mod.owner@example.test", "superadmin"],
    ["modCarta01", "mod.carta@example.test", null],
    ["modGuest01", "mod.guest@example.test", null],
  ]) {
    try {
      await auth.deleteUser(uid)
    } catch {
      // La cuenta ficticia todavía no existe.
    }
    await auth.createUser({ uid, email, password, emailVerified: true })
    if (role) await auth.setCustomUserClaims(uid, { role })
  }
  const claimsBefore = (await auth.getUser("modGuest01")).customClaims ?? null
  const owner = await signIn("mod.owner@example.test")
  const carta = await signIn("mod.carta@example.test")
  const guest = await signIn("mod.guest@example.test")
  await runCasaStaff(owner, { action: "grant", uid: "modCarta01", template: "carta", permissions: [] })
  await assert.rejects(() => runCasaStaff(carta, { action: "invite", email: "otra@example.test", template: "carta" }), CasaAccessError)
  const categoryId = await runCasaCatalog(carta, { action: "category-create", name: "Horno prueba", description: "Solo Casa", sortOrder: 1 })
  const productId = await runCasaCatalog(carta, {
    action: "product-create",
    name: "Alfa prueba",
    description: "Producto de Casa",
    priceClp: 1200,
    categoryId,
    availability: "available",
    isFeatured: true,
    isVisible: true,
    sortOrder: 1,
  })
  await runCasaCatalog(carta, { action: "product-price", id: productId, priceClp: 1800 })
  let menu = await readCasaMenu()
  assert.equal(menu.source, "emulator")
  assert.equal(menu.products.some((item) => item.name === "Alfa prueba" && item.priceClp === 1800), true)
  await runCasaCatalog(carta, {
    action: "save-product",
    product: {
      id: productId,
      categoryId,
      name: "Alfa prueba",
      description: "Producto de Casa",
      priceClp: 1800,
      availability: "available",
      isFeatured: true,
      isVisible: false,
      sortOrder: 1,
    },
  })
  menu = await readCasaMenu()
  assert.equal(menu.products.some((item) => item.id === productId), false)
  const published = await runCasaCatalog(carta, { action: "publish" })
  assert.equal(published, "branches/casa-piu/catalog/public")
  assert.equal((await db.collection("products").doc("marca-restaurant").get()).data().priceClp, 16900)
  assert.equal((await db.collection("catalog").doc("public").get()).data().marker, "restaurant")

  const open = await runCasaStaff(owner, { action: "invite", email: "nadie@example.test", template: "lectura", permissions: [] })
  const stored = await db.collection("branches").doc("casa-piu").collection("invitations").limit(5).get()
  const invite = stored.docs.find((item) => item.get("email") === "nadie@example.test")
  await runCasaStaff(owner, { action: "revoke-invite", id: invite.id })
  assert.equal((await invite.ref.get()).get("status"), "revoked")
  assert.equal(open.mailed, false)

  const created = await runCasaStaff(owner, { action: "invite", email: "mod.guest@example.test", template: "carta", permissions: [] })
  const accepted = await runCasaStaff(guest, { action: "accept", token: created.token })
  assert.equal(accepted.template, "carta")
  const membership = await db.collection("branches").doc("casa-piu").collection("memberships").doc("modGuest01").get()
  await runCasaStaff(owner, { action: "permissions", uid: "modGuest01", template: "personalizado", permissions: ["catalog.read"], expectedRevision: membership.data().revision })
  await assert.rejects(() => runCasaCatalog(guest, { action: "publish" }), CasaAccessError)
  const revised = await db.collection("branches").doc("casa-piu").collection("memberships").doc("modGuest01").get()
  await runCasaStaff(owner, { action: "suspend", uid: "modGuest01", expectedRevision: revised.data().revision })
  const suspended = await db.collection("branches").doc("casa-piu").collection("memberships").doc("modGuest01").get()
  await runCasaStaff(owner, { action: "restore", uid: "modGuest01", expectedRevision: suspended.data().revision })
  const restored = await db.collection("branches").doc("casa-piu").collection("memberships").doc("modGuest01").get()
  await runCasaStaff(owner, { action: "revoke", uid: "modGuest01", expectedRevision: restored.data().revision })
  await assert.rejects(() => runCasaCatalog(guest, { action: "publish" }), CasaAccessError)
  const audit = await db.collection("branches").doc("casa-piu").collection("auditLogs").limit(10).get()
  assert.equal(audit.size > 0, true)
  assert.deepEqual((await auth.getUser("modGuest01")).customClaims ?? null, claimsBefore)
  assert.equal((await db.collection("staff").doc("modGuest01").get()).data().marker, "restaurant")
  assert.equal((await db.collection("staff").doc("modGuest01").get()).data().role, "mesero")
  assert.equal((await db.collection("invitations").doc("marca-restaurant").get()).data().marker, "restaurant")
  assert.equal((await db.collection("categories").doc("marca-restaurant").get()).data().marker, "restaurant")
})
