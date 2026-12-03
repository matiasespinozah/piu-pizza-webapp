import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { BranchIdError } from "@/lib/branches/errors"
import { branchRegistry } from "@/lib/branches/registry"
import {
  branchForLegacyPublicRoutes,
  capabilityEnabled,
  enabledBranches,
  findBranchBySlug,
  requireBranch,
  withBranchId,
} from "@/lib/branches/resolve"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

test("restaurant y casa-piu existen y un id desconocido no se vuelve restaurant", () => {
  assert.equal(requireBranch("restaurant").id, "restaurant")
  assert.equal(requireBranch("casa-piu").id, "casa-piu")
  assert.throws(() => requireBranch("otro"), (error) => error instanceof BranchIdError && error.code === "unknown")
  assert.throws(() => requireBranch(""), (error) => error instanceof BranchIdError && error.code === "empty")
  assert.throws(() => requireBranch("  "), (error) => error instanceof BranchIdError && error.code === "empty")
  assert.throws(() => requireBranch(" restaurant"), (error) => error instanceof BranchIdError && error.code === "unknown")
  assert.throws(() => withBranchId("casa", { date: "2026-12-02" }), BranchIdError)
})

test("casa está apagada y restaurant sigue marcado como el local de las rutas históricas", () => {
  const restaurant = requireBranch("restaurant")
  const casa = requireBranch("casa-piu")
  assert.equal(restaurant.status, "active")
  assert.equal(restaurant.legacyPublicRoutes, true)
  assert.equal(restaurant.operations.kind, "existing-firestore")
  assert.equal(casa.status, "disabled")
  assert.equal(casa.operations.kind, "unconfigured")
  assert.equal(capabilityEnabled(casa, "publicReservations"), false)
  assert.equal(capabilityEnabled(casa, "publicCatalog"), false)
  assert.equal(capabilityEnabled(restaurant, "publicReservations"), true)
  assert.deepEqual(enabledBranches().map((branch) => branch.id), ["restaurant"])
  assert.equal(branchForLegacyPublicRoutes().id, "restaurant")
  assert.equal(findBranchBySlug("casa-piu")?.publicBasePath, "/casa")
  assert.equal(findBranchBySlug("") , null)
})

test("un tercer local de prueba se resuelve sin un condicional de casa", () => {
  const norte = {
    ...requireBranch("casa-piu"),
    id: "norte",
    slug: "norte",
    name: "Local de prueba",
    status: "disabled",
    legacyPublicRoutes: false,
  }
  const registry = [...branchRegistry, norte]
  assert.equal(requireBranch("norte", registry).name, "Local de prueba")
  assert.equal(withBranchId("norte", { partySize: 2 }, registry).branchId, "norte")
  assert.throws(() => requireBranch("sur", registry), BranchIdError)
})

test("los servicios actuales de reservas y carta no importan el registro nuevo", () => {
  for (const path of [
    "src/server/reservations/service.ts",
    "src/server/dal/catalog.ts",
    "src/server/catalog/publish.ts",
    "src/app/carta/page.tsx",
    "src/app/reservas/page.tsx",
    "src/app/page.tsx",
  ]) {
    assert.equal(text(path).includes("@/lib/branches"), false, path)
  }
})
