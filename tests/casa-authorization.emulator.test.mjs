import test from "node:test"
import assert from "node:assert/strict"

import { CasaAccessError } from "@/lib/casa/access"
import { sealSimulatedCasaIdentity } from "@/lib/casa/verified"
import {
  grantCasaMembership,
  requireCasaPermission,
  resolveCasaMembership,
  restoreCasaMembership,
  revokeCasaMembership,
  runCasaAuthorized,
  suspendCasaMembership,
  updateCasaMembership,
} from "@/server/casa/authorization/service"
import { getDb } from "@/server/firebase/firestore"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
process.env.PIU_CASA_SIMULATED_IDENTITY = "on"
delete process.env.FIREBASE_AUTH_EMULATOR_HOST

const owner = sealSimulatedCasaIdentity({
  authenticated: true,
  uid: "casaOwner01",
  account: "active",
  session: "valid",
  globalOwner: true,
  restaurantRole: "superadmin",
})

const worker = sealSimulatedCasaIdentity({
  authenticated: true,
  uid: "casaWorker1",
  account: "active",
  session: "valid",
  globalOwner: false,
  restaurantRole: null,
})

const restaurant = sealSimulatedCasaIdentity({
  authenticated: true,
  uid: "restAdmin01",
  account: "active",
  session: "valid",
  globalOwner: false,
  restaurantRole: "admin",
})

test("una membresía de Casa no escribe el personal ni el rol de Restaurant", async () => {
  const { resetCasaBranch } = await import("@/server/casa/testing/reset")
  await resetCasaBranch()
  const db = getDb()
  await db.collection("branches").doc("casa-piu").collection("memberships").doc(worker.uid).delete()
  await db.collection("staff").doc("casaWorker1").set({ marker: "restaurant", role: "admin" })
  await db.collection("staff").doc("restAdmin01").set({ marker: "restaurant", role: "admin" })
  const beforeWorker = (await db.collection("staff").doc("casaWorker1").get()).data()
  const beforeAdmin = (await db.collection("staff").doc("restAdmin01").get()).data()

  const granted = await grantCasaMembership(owner, { uid: worker.uid, template: "reservas" })
  assert.equal(granted.revision, 1)
  assert.equal(granted.permissions.includes("reservations.confirm"), true)
  assert.equal(granted.permissions.includes("catalog.publish"), false)
  await requireCasaPermission(worker, "reservations.confirm")
  await assert.rejects(() => requireCasaPermission(worker, "catalog.publish"), (error) => error instanceof CasaAccessError && error.code === "forbidden")
  await assert.rejects(() => requireCasaPermission(restaurant, "reservations.read"), (error) => error.code === "no-membership")
  await assert.rejects(
    () => grantCasaMembership(worker, { uid: "otraCuenta1", template: "administrador" }),
    (error) => error.code === "forbidden",
  )
  await assert.rejects(
    () => updateCasaMembership(worker, { uid: worker.uid, template: "administrador", expectedRevision: 1 }),
    (error) => error.code === "forbidden",
  )
  await assert.rejects(
    () => updateCasaMembership(owner, { uid: owner.uid, template: "administrador", expectedRevision: 1 }),
    (error) => error.code === "escalation",
  )

  const custom = await updateCasaMembership(owner, {
    uid: worker.uid,
    template: "personalizado",
    permissions: ["catalog.read", "reservations.read"],
    expectedRevision: 1,
  })
  assert.equal(custom.revision, 2)
  await assert.rejects(
    () => updateCasaMembership(owner, { uid: worker.uid, template: "lectura", expectedRevision: 1 }),
    (error) => error.code === "stale-revision",
  )

  const pair = await Promise.allSettled([
    updateCasaMembership(owner, { uid: worker.uid, template: "carta", expectedRevision: 2 }),
    updateCasaMembership(owner, { uid: worker.uid, template: "mesero", expectedRevision: 2 }),
  ])
  assert.equal(pair.filter((item) => item.status === "fulfilled").length, 1)
  assert.equal(pair.filter((item) => item.status === "rejected").length, 1)
  const current = await resolveCasaMembership(worker.uid)
  assert.equal(current.revision, 3)
  assert.equal(current.template === "carta" || current.template === "mesero", true)

  let ran = false
  const race = await Promise.allSettled([
    revokeCasaMembership(owner, worker.uid, current.revision),
    runCasaAuthorized(worker, current.template === "carta" ? "catalog.read" : "service.read", () => {
      ran = true
    }),
  ])
  assert.equal(race.some((item) => item.status === "fulfilled"), true)
  await assert.rejects(() => requireCasaPermission(worker, "catalog.read"), (error) => error.code === "membership-revoked")
  assert.equal(ran === true || race[1].status === "rejected", true)

  const again = await grantCasaMembership(owner, { uid: worker.uid, template: "lectura" })
  await suspendCasaMembership(owner, worker.uid, again.revision)
  await assert.rejects(() => requireCasaPermission(worker, "reservations.read"), (error) => error.code === "membership-suspended")
  const suspended = await resolveCasaMembership(worker.uid)
  await requireCasaPermission(owner, "staff.read")
  assert.deepEqual((await db.collection("staff").doc("casaWorker1").get()).data(), beforeWorker)
  assert.deepEqual((await db.collection("staff").doc("restAdmin01").get()).data(), beforeAdmin)
  assert.equal((await db.collection("branches").doc("casa-piu").collection("memberships").doc(worker.uid).get()).data().status, "suspended")
  assert.equal(suspended.permissions.length > 0, true)
  const restored = await restoreCasaMembership(owner, worker.uid, suspended.revision)
  assert.equal(restored.status, "active")
  await requireCasaPermission(worker, "reservations.read")
  const audit = await db.collection("branches").doc("casa-piu").collection("auditLogs").limit(20).get()
  assert.equal(audit.docs.some((item) => item.data().targetUid === worker.uid && item.data().kind === "membership"), true)
  assert.equal(JSON.stringify(audit.docs.map((item) => item.data())).includes("token"), false)
})
