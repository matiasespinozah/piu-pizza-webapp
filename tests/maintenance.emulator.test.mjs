import { getAuth } from "firebase-admin/auth"
import test from "node:test"
import assert from "node:assert/strict"

import { resolveMaintenanceState } from "../src/lib/maintenance/schedule.ts"
import { maintenanceAccessDenied } from "../src/server/maintenance/gate.ts"
import { getAdminApp } from "../src/server/firebase/admin.ts"
import { getDb } from "../src/server/firebase/firestore.ts"
import { isMaintenanceActive, readMaintenanceDocument, saveMaintenanceSettings } from "../src/server/maintenance/settings.ts"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore tiene que ser el emulador.")
assert.equal(process.env.PIU_MAINTENANCE_MODE, "on")
assert.equal(process.env.PIU_FIREBASE_DATA, "on")

const auth = getAuth(getAdminApp())
const password = "EmulatorOnly-1"
const stamp = Date.now()
let serial = 0

function email(name) {
  serial += 1
  return `${name}-${stamp}-${serial}@example.test`
}

async function ownerUid() {
  const account = email("propietario")
  const user = await auth.createUser({ email: account, password, emailVerified: true })
  await auth.setCustomUserClaims(user.uid, { role: "superadmin" })
  return user.uid
}

async function resetMaintenance() {
  await getDb().collection("restaurantSettings").doc("maintenance").delete()
}

test("la ventana programada se activa y apaga sola en America/Santiago", async () => {
  await resetMaintenance()
  const uid = await ownerUid()
  await saveMaintenanceSettings(uid, {
    intent: "save",
    mode: "scheduled",
    start: { date: "2026-12-04", time: "00:00" },
    end: { date: "2026-12-04", time: "03:00" },
  })
  const doc = await readMaintenanceDocument()
  const window = resolveMaintenanceState(doc)
  assert.ok(window.scheduledStartAt && window.scheduledEndAt)
  const before = new Date(Date.parse(window.scheduledStartAt) - 60_000)
  const during = new Date((Date.parse(window.scheduledStartAt) + Date.parse(window.scheduledEndAt)) / 2)
  const after = new Date(Date.parse(window.scheduledEndAt) + 60_000)
  assert.equal(await isMaintenanceActive(before), false)
  assert.equal(await isMaintenanceActive(during), true)
  assert.equal(await isMaintenanceActive(after), false)
})

test("acceso por rol con mantenimiento inmediato", () => {
  const live = resolveMaintenanceState({ mode: "now" }).live
  assert.equal(live, true)
  assert.equal(maintenanceAccessDenied("superadmin", live, "/api/visitas"), false)
  assert.equal(maintenanceAccessDenied("admin", live, "/api/visitas"), true)
  assert.equal(maintenanceAccessDenied("mesero", live, "/api/visitas"), true)
  assert.equal(maintenanceAccessDenied(null, live, "/api/visitas"), true)
  assert.equal(maintenanceAccessDenied("admin", live, "/api/admin/reservations/sweep"), false)
})

test("cancelar, extender y desactivación de emergencia en Firestore", async () => {
  await resetMaintenance()
  const uid = await ownerUid()
  await saveMaintenanceSettings(uid, {
    intent: "save",
    mode: "scheduled",
    start: { date: "2026-12-10", time: "01:00" },
    end: { date: "2026-12-10", time: "04:00" },
  })
  await saveMaintenanceSettings(uid, { intent: "extend", extendHours: 2 })
  const extended = resolveMaintenanceState(await readMaintenanceDocument())
  assert.ok(extended.scheduledEndAt)
  assert.ok(Date.parse(extended.scheduledEndAt) > Date.parse("2026-12-10T07:00:00.000Z"))

  await saveMaintenanceSettings(uid, { intent: "cancel" })
  assert.equal((await isMaintenanceActive()).valueOf(), false)

  await getDb().collection("restaurantSettings").doc("maintenance").set({ mode: "now", enabled: true }, { merge: true })
  assert.equal(await isMaintenanceActive(), true)
  await getDb().collection("restaurantSettings").doc("maintenance").set({ mode: "off", enabled: false, scheduledStartAt: null, scheduledEndAt: null }, { merge: true })
  assert.equal(await isMaintenanceActive(), false)
})

test("la ruta pública de mantenimiento responde 503", async () => {
  const { GET } = await import("../src/app/mantenimiento/route.ts")
  const response = GET()
  assert.equal(response.status, 503)
  assert.match(response.headers.get("cache-control") ?? "", /no-store/)
  const html = await response.text()
  assert.match(html, /WhatsApp Restaurant PIÙ/)
  assert.doesNotMatch(html, /WhatsApp Casa PIÙ/)
})