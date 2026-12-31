import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"

import { maintenanceHostingArmed, maintenanceLocksUntilConfigured } from "../src/lib/maintenance/config.ts"
import {
  isMaintenanceCronApi,
  isMaintenanceExemptApi,
  isMaintenanceExemptPath,
  isMaintenanceLoginApi,
  isMaintenanceLoginPath,
} from "../src/lib/maintenance/paths.ts"
import { maintenanceDocumentHtml } from "../src/lib/maintenance/document.ts"
import { applyMaintenanceDeployLock, resolveMaintenanceState } from "../src/lib/maintenance/schedule.ts"
import { maintenanceDevPinConfigured, verifyMaintenanceDevPin } from "../src/server/maintenance/dev-pin.ts"

const root = fileURLToPath(new URL("..", import.meta.url))

function text(path) {
  return readFileSync(join(root, path), "utf8")
}

function walk(dir) {
  const files = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) files.push(...walk(path))
    else if (entry === "route.ts") files.push(path)
  }
  return files
}

test("la clave de desarrollador se valida solo en el servidor", () => {
  assert.equal(maintenanceDevPinConfigured({}), false)
  assert.equal(maintenanceDevPinConfigured({ PIU_MAINTENANCE_DEV_PIN: "2001" }), true)
  assert.equal(verifyMaintenanceDevPin("2001", { PIU_MAINTENANCE_DEV_PIN: "2001" }), true)
  assert.equal(verifyMaintenanceDevPin("2000", { PIU_MAINTENANCE_DEV_PIN: "2001" }), false)
  assert.equal(verifyMaintenanceDevPin("", { PIU_MAINTENANCE_DEV_PIN: "2001" }), false)
})

test("el mantenimiento del hosting nace apagado sin PIU_MAINTENANCE_MODE", () => {
  assert.equal(maintenanceHostingArmed({}), false)
  assert.equal(maintenanceHostingArmed({ PIU_MAINTENANCE_MODE: "off" }), false)
  assert.equal(maintenanceHostingArmed({ PIU_MAINTENANCE_MODE: "on" }), true)
  assert.equal(maintenanceLocksUntilConfigured({ PIU_MAINTENANCE_MODE: "on", PIU_MAINTENANCE_IF_UNSET: "on" }), true)
  assert.equal(maintenanceLocksUntilConfigured({ PIU_MAINTENANCE_MODE: "on" }), false)
  const forced = applyMaintenanceDeployLock({ mode: "off", enabled: false, deployLockReleased: true }, "2026-12-03-noche")
  assert.equal(resolveMaintenanceState(forced).live, true)
  const released = applyMaintenanceDeployLock({ mode: "off", enabled: false, deployLockId: "2026-12-03-noche" }, "2026-12-03-noche")
  assert.equal(resolveMaintenanceState(released).live, false)
})

test("login, crons y la pantalla pública siguen exentos", () => {
  assert.equal(isMaintenanceLoginPath("/admin/login"), true)
  assert.equal(isMaintenanceLoginPath("/casa-admin/login"), true)
  assert.equal(isMaintenanceExemptPath("/mantenimiento"), true)
  assert.equal(isMaintenanceLoginApi("/admin/session"), true)
  assert.equal(isMaintenanceLoginApi("/admin/casa/session"), true)
  assert.equal(isMaintenanceLoginApi("/api/admin/join"), true)
  assert.equal(isMaintenanceCronApi("/api/admin/reservations/sweep"), true)
  assert.equal(isMaintenanceCronApi("/api/admin/reservations/mail"), true)
  assert.equal(isMaintenanceCronApi("/api/casa/reminders"), true)
  assert.equal(isMaintenanceExemptApi("/api/admin/maintenance"), true)
  assert.equal(isMaintenanceExemptApi("/api/visitas"), false)
})

test("la pantalla de mantenimiento ofrece el WhatsApp del Restaurant y oculta Casa si está apagada", () => {
  const html = maintenanceDocumentHtml()
  assert.match(html, /WhatsApp Restaurant PIÙ/)
  assert.match(html, /56928873619/)
  assert.doesNotMatch(html, /WhatsApp Casa PIÙ/)
  assert.doesNotMatch(html, /56927214013/)
  assert.match(html, /\/admin\/login/)
})

test("las APIs públicas del sitio llevan el guard de mantenimiento", () => {
  const apiRoot = join(root, "src/app/api")
  const routes = walk(apiRoot)
  const missing = []
  const exempt = ["/api/admin/maintenance", "/api/admin/join"]
  for (const file of routes) {
    const rel = file.slice(root.length).replaceAll("\\", "/")
    const source = readFileSync(file, "utf8")
    const path = "/" + rel.replace(/^src\/app/, "").replace(/\/route\.ts$/, "")
    if (exempt.some((item) => path === item || path.endsWith(item))) continue
    if (isMaintenanceExemptApi(path) || isMaintenanceCronApi(path) || isMaintenanceLoginApi(path)) continue
    if (!source.includes("blockUnlessMaintenanceOwner")) missing.push(path)
  }
  assert.deepEqual(missing, [])
})

test("una ventana programada se enciende y apaga sin redeploy", () => {
  const start = "2026-12-04T03:00:00.000Z"
  const end = "2026-12-04T06:00:00.000Z"
  const before = resolveMaintenanceState({ mode: "scheduled", scheduledStartAt: start, scheduledEndAt: end }, new Date(Date.parse(start) - 1)).live
  const during = resolveMaintenanceState({ mode: "scheduled", scheduledStartAt: start, scheduledEndAt: end }, new Date("2026-12-04T04:30:00.000Z")).live
  const after = resolveMaintenanceState({ mode: "scheduled", scheduledStartAt: start, scheduledEndAt: end }, new Date(end)).live
  assert.equal(before, false)
  assert.equal(during, true)
  assert.equal(after, false)
})

test("las rutas mutables de admin y api llevan guard", () => {
  const roots = ["src/app/api", "src/app/admin"].map((dir) => join(root, dir))
  const missing = []
  for (const file of roots.flatMap((dir) => walk(dir))) {
    const rel = file.slice(root.length).replaceAll("\\", "/")
  const source = readFileSync(file, "utf8")
    const path = "/" + rel.replace(/^src\/app/, "").replace(/\/route\.ts$/, "")
    const mutates = /export async function (POST|PATCH|DELETE)\b/.test(source)
    if (!mutates) continue
    if (isMaintenanceLoginApi(path) || isMaintenanceExemptApi(path) || isMaintenanceCronApi(path)) continue
    if (!source.includes("blockUnlessMaintenanceOwner")) missing.push(path)
  }
  assert.deepEqual(missing, [])
})

test("el layout redirige al documento con 503", () => {
  const source = readFileSync(join(root, "src/components/features/layout/site-access.tsx"), "utf8")
  assert.match(source, /redirect\("\/mantenimiento"\)/)
  const route = readFileSync(join(root, "src/app/mantenimiento/route.ts"), "utf8")
  assert.match(route, /status:\s*503/)
  assert.match(route, /maintenanceNoStoreHeaders/)
  assert.match(text("src/lib/maintenance/document.ts"), /no-store/)
})