import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { spawnSync } from "node:child_process"

import { CasaAccessError } from "@/lib/casa/access"
import { parseCasaInvitationDraft } from "@/lib/casa/invitations"
import {
  assertCasaAccess,
  assertCasaOwner,
  getCasaEffectivePermissions,
  parseCasaIdentity,
} from "@/lib/casa/membership"
import { permissionsForTemplate } from "@/lib/casa/permissions"
import { readStaffRole } from "@/lib/auth/roles"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

function person(overrides = {}) {
  return {
    authenticated: true,
    uid: "casaWorker1",
    account: "active",
    session: "valid",
    globalOwner: false,
    restaurantRole: null,
    ...overrides,
  }
}

function owner(overrides = {}) {
  return person({ uid: "casaOwner01", globalOwner: true, restaurantRole: "superadmin", ...overrides })
}

function card(template, status = "active", uid = "casaWorker1") {
  return {
    uid,
    branchId: "casa-piu",
    template,
    permissions: status === "revoked" ? [] : permissionsForTemplate(template),
    status,
    revision: 1,
    grantedBy: "casaOwner01",
    updatedBy: "casaOwner01",
    createdAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
  }
}

function denies(identity, permission, membership, code) {
  assert.throws(() => assertCasaAccess(identity, permission, membership), (error) => error instanceof CasaAccessError && error.code === code)
}

test("la autorización de Casa niega por defecto y no hereda un rol de Restaurant", () => {
  denies(person({ authenticated: false, uid: "" }), "reservations.read", null, "unauthenticated")
  denies(person({ uid: "corto" }), "reservations.read", null, "invalid-identity")
  denies(person({ account: "suspended" }), "reservations.read", card("administrador"), "account-suspended")
  denies(person({ account: "disabled" }), "reservations.read", card("administrador"), "account-disabled")
  denies(person({ session: "invalid" }), "reservations.read", card("administrador"), "invalid-session")
  denies(person({ session: "revoked" }), "reservations.read", card("administrador"), "revoked-session")
  denies(person(), "reservations.read", null, "no-membership")
  denies(person(), "reservations.read", card("administrador", "suspended"), "membership-suspended")
  denies(person(), "reservations.read", card("administrador", "revoked"), "membership-revoked")
  denies(person(), "reservations.read", card("administrador", "active", "otraCuenta1"), "no-membership")
  denies(person(), "staff.permissions", card("administrador"), "forbidden")
  assertCasaAccess(person(), "reservations.read", card("administrador"))
  denies(person(), "reservations.confirm", card("lectura"), "forbidden")
  denies(person(), "catalog.publish", card("reservas"), "forbidden")
  denies(person(), "reservations.confirm", card("carta"), "forbidden")
  denies(person(), "settings.hours", card("mesero"), "forbidden")
  denies(person(), "products.update", card("mesero"), "forbidden")
  const custom = card("personalizado")
  custom.permissions = permissionsForTemplate("personalizado", ["catalog.read"])
  assertCasaAccess(person(), "catalog.read", custom)
  denies(person(), "catalog.publish", custom, "forbidden")
  denies(person(), "inventado.permiso", card("administrador"), "unknown-permission")
  denies(person({ restaurantRole: "admin" }), "reservations.read", null, "no-membership")
  denies(person({ restaurantRole: "mesero" }), "service.arrive", null, "no-membership")
  assert.throws(() => assertCasaAccess(person(), "reservations.read", card("administrador"), "restaurant"), (error) => error.code === "wrong-branch")
  assert.throws(() => parseCasaIdentity(person({ globalOwner: true, restaurantRole: "admin" })), (error) => error.code === "escalation")
  assert.throws(() => permissionsForTemplate("personalizado", ["staff.permissions"]), (error) => error.code === "escalation")
  denies(owner({ account: "suspended" }), "staff.permissions", null, "account-suspended")
  denies(owner({ session: "revoked" }), "staff.permissions", null, "revoked-session")
  denies(owner({ session: "invalid" }), "reservations.read", null, "invalid-session")
  assertCasaOwner(owner())
  assert.throws(() => assertCasaOwner(person({ restaurantRole: "admin" })), (error) => error.code === "forbidden")
  assert.equal(getCasaEffectivePermissions(owner(), null).includes("staff.suspend"), true)
  assert.equal(getCasaEffectivePermissions(person({ restaurantRole: "admin" }), card("carta")).includes("reservations.confirm"), false)
  assert.equal(getCasaEffectivePermissions(person(), card("carta")).includes("catalog.publish"), true)
  assert.equal(readStaffRole("casa_staff"), null)
  assert.equal(readStaffRole("admin"), "admin")
  assert.throws(() => parseCasaInvitationDraft({ branchId: "casa-piu", template: "carta", permissions: [], restaurantRole: "admin" }), CasaAccessError)
  const draft = parseCasaInvitationDraft({ branchId: "casa-piu", template: "carta", permissions: [], restaurantRole: null })
  assert.equal(draft.permissions.includes("catalog.publish"), true)
  assert.equal(draft.permissions.includes("reservations.confirm"), false)
  const source = text("src/server/casa/authorization/service.ts") + text("src/lib/casa/membership.ts") + text("src/lib/casa/permissions.ts")
  for (const forbidden of ["setCustomUserClaims", "revokeRefreshTokens", "listUsers", "@/server/auth", "@/server/staff", "staffDirectory"]) {
    assert.equal(source.includes(forbidden), false, forbidden)
  }
  const blocked = spawnSync(
    process.execPath,
    [
      "--import",
      "./tests/register-alias.mjs",
      "--input-type=module",
      "-e",
      `import { sealSimulatedCasaIdentity } from "./src/lib/casa/verified.ts"
       import { grantCasaMembership } from "./src/server/casa/authorization/service.ts"
       const owner = sealSimulatedCasaIdentity({ authenticated: true, uid: "casaOwner01", account: "active", session: "valid", globalOwner: true, restaurantRole: "superadmin" })
       grantCasaMembership(owner, { uid: "casaWorker1", template: "lectura" })
         .then(() => process.exit(2))
         .catch((error) => process.exit(error.code === "production-blocked" ? 0 : 1))`,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        FIRESTORE_EMULATOR_HOST: "",
        FIREBASE_AUTH_EMULATOR_HOST: "",
        GCLOUD_PROJECT: "",
        GOOGLE_CLOUD_PROJECT: "",
        GOOGLE_APPLICATION_CREDENTIALS: "",
        PIU_FIREBASE_DATA: "",
        PIU_CASA_SIMULATED_IDENTITY: "on",
        FIREBASE_AUTH_EMULATOR_HOST: "",
      },
    },
  )
  assert.equal(blocked.status, 0)
})
