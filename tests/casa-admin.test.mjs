import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { casaSectionsFor } from "@/lib/casa/admin-nav"
import { casaActionLabel, casaEventsToHistory } from "@/lib/casa/admin/reservation-events"
import { getCasaEffectivePermissions } from "@/lib/casa/membership"
import { permissionsForTemplate } from "@/lib/casa/permissions"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

function labels(template) {
  const permissions = getCasaEffectivePermissions(
    {
      authenticated: true,
      uid: "casaWorker1",
      account: "active",
      session: "valid",
      globalOwner: false,
      restaurantRole: null,
      email: "casa@example.test",
      emailVerified: true,
    },
    {
      uid: "casaWorker1",
      branchId: "casa-piu",
      template,
      permissions: permissionsForTemplate(template),
      status: "active",
      revision: 1,
      grantedBy: "casaOwner01",
      updatedBy: "casaOwner01",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
  )
  return casaSectionsFor(permissions).map((item) => item.section)
}

test("el menú de Casa sigue el permiso y no el rol de Restaurant", () => {
  assert.deepEqual(labels("administrador"), ["inicio", "reservas", "disponibilidad", "carta", "configuracion"])
  assert.deepEqual(labels("reservas"), ["inicio", "reservas", "disponibilidad"])
  assert.deepEqual(labels("carta"), ["inicio", "carta"])
  assert.deepEqual(labels("mesero"), ["atencion"])
  assert.equal(labels("carta").includes("reservas"), false)
  assert.equal(labels("reservas").includes("carta"), false)
  assert.equal(labels("reservas").includes("personal"), false)
  assert.equal(labels("mesero").includes("personal"), false)
  const owner = casaSectionsFor(
    getCasaEffectivePermissions(
      {
        authenticated: true,
        uid: "casaOwner01",
        account: "active",
        session: "valid",
        globalOwner: true,
        restaurantRole: "superadmin",
        email: "owner@example.test",
        emailVerified: true,
      },
      null,
    ),
  ).map((item) => item.section)
  assert.deepEqual(owner, ["inicio", "reservas", "disponibilidad", "carta", "configuracion", "personal"])
})

test("la carta de Casa reutiliza el editor de Restaurant contra las APIs de Casa", () => {
  const source = text("src/components/features/casa/admin/casa-catalog.tsx")
  assert.match(source, /CatalogEditor/)
  assert.match(source, /\/admin\/casa\/catalog/)
  assert.equal(source.includes("Actualizar web"), false)
  assert.match(text("src/server/casa/admin/catalog.ts"), /save-product/)
  assert.match(text("src/server/casa/admin/catalog.ts"), /save-category/)
  assert.match(text("src/server/casa/admin/catalog.ts"), /delete-product/)
})

test("el panel de Casa no escribe la sesión ni el claim de Restaurant", () => {
  const files = [
    "src/server/casa/authorization/panel.ts",
    "src/app/casa-admin/(panel)/layout.tsx",
    "src/components/features/casa/admin/login-form.tsx",
    "src/components/features/casa/admin/casa-admin-frame.tsx",
  ]
  for (const file of files) {
    const source = text(file)
    assert.equal(source.includes("createStaffSession"), false, file)
    assert.equal(source.includes("setCustomUserClaims"), false, file)
    assert.equal(source.includes("/admin/session"), false, file)
    assert.equal(source.includes("piu_session"), file === "src/server/casa/authorization/panel.ts")
  }
  assert.match(text("src/components/features/casa/admin/login-form.tsx"), /\/admin\/casa\/session/)
  assert.match(text("src/server/casa/authorization/panel.ts"), /readStaffSession/)
})
