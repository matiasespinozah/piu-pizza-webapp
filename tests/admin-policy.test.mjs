import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"

import { canViewSection, homeForRole, loginLandingForRole } from "../src/lib/auth/permissions.ts"
import { casaAdminEnabled, casaBackgroundJobsEnabled, casaPeriodicBackupEnabled } from "../src/lib/casa/target.ts"
import { casaReservationStatusEnabled, casaReservationWritesEnabled } from "../src/lib/casa/reservations/writes.ts"
import { readStaffRole } from "../src/lib/auth/roles.ts"
import {
  authTimeIsFresh,
  requestIsTrusted,
  safeAdminRedirect,
  sessionIsExpired,
  sessionMaxAgeMs,
} from "../src/lib/auth/session-policy.ts"
import { decideStaffSession } from "../src/lib/auth/staff-session.ts"

const root = fileURLToPath(new URL("..", import.meta.url))

function text(path) {
  return readFileSync(join(root, path), "utf8")
}

const now = Date.parse("2026-11-06T12:00:00.000Z")

test("el ingreso reciente se acepta y el viejo no", () => {
  assert.equal(authTimeIsFresh(now / 1000, now), true)
  assert.equal(authTimeIsFresh(now / 1000 - 301, now), false)
  assert.equal(authTimeIsFresh(now / 1000 + 30, now), false)
  assert.equal(authTimeIsFresh("ahora", now), false)
})

test("una sesión vencida no se considera vigente", () => {
  assert.equal(sessionMaxAgeMs, 8 * 60 * 60 * 1000)
  assert.equal(sessionIsExpired(now / 1000 - 1, now), true)
  assert.equal(sessionIsExpired(now / 1000 + 60, now), false)
  assert.equal(sessionIsExpired(undefined, now), true)
})

test("sin rol no hay sesión, aunque el token sea reciente", () => {
  const decision = decideStaffSession(
    { uid: "abc1234567", email: "equipo@example.test", role: "cliente", auth_time: now / 1000 },
    now
  )
  assert.deepEqual(decision, { ok: false, reason: "forbidden" })
  assert.equal(readStaffRole("cliente"), null)
})

test("admin y superadmin salen del token, no de un dato aparte", () => {
  const admin = decideStaffSession(
    { uid: "abc1234567", email: "equipo@example.test", name: "Ana", role: "admin", auth_time: now / 1000 },
    now
  )
  const owner = decideStaffSession(
    { uid: "abc1234567", role: "superadmin", auth_time: now / 1000 },
    now
  )
  assert.equal(admin.ok && admin.session.role, "admin")
  assert.equal(admin.ok && admin.session.email, "equipo@example.test")
  assert.equal(admin.ok && admin.session.displayName, "Ana")
  assert.equal(owner.ok && owner.session.role, "superadmin")
})

test("un token reciente con rol, pero de un ingreso viejo, no crea sesión", () => {
  const decision = decideStaffSession(
    { uid: "abc1234567", role: "admin", auth_time: now / 1000 - 301 },
    now
  )
  assert.deepEqual(decision, { ok: false, reason: "stale" })
})

test("el rol admin no ve personal ni configuración", () => {
  assert.equal(canViewSection("admin", "inicio"), true)
  assert.equal(canViewSection("admin", "reservas"), true)
  assert.equal(canViewSection("admin", "personal"), false)
  assert.equal(canViewSection("admin", "configuracion"), false)
  assert.equal(canViewSection("admin", "atencion"), false)
  assert.equal(canViewSection("superadmin", "personal"), true)
  assert.equal(canViewSection("superadmin", "configuracion"), true)
  assert.equal(canViewSection("superadmin", "atencion"), false)
  assert.equal(canViewSection("superadmin", "metricas"), true)
  assert.equal(canViewSection("admin", "metricas"), false)
  assert.equal(canViewSection("mesero", "metricas"), false)
  assert.equal(canViewSection("mesero", "atencion"), true)
  assert.equal(canViewSection("mesero", "inicio"), false)
  assert.equal(canViewSection("mesero", "reservas"), false)
  assert.equal(canViewSection("mesero", "carta"), false)
  assert.equal(canViewSection("mesero", "personal"), false)
  assert.equal(canViewSection("mesero", "configuracion"), false)
})

test("la cookie solo se crea si el pedido viene del propio sitio", () => {
  const ok = {
    origin: "https://piu.example",
    host: "interno",
    forwardedHost: "piu.example",
    requestedWith: "admin-login",
  }
  assert.equal(requestIsTrusted(ok), true)
  assert.equal(requestIsTrusted({ ...ok, requestedWith: null }), false)
  assert.equal(requestIsTrusted({ ...ok, origin: "https://evil.example" }), false)
  assert.equal(requestIsTrusted({ ...ok, origin: null }), false)
  assert.equal(requestIsTrusted({ ...ok, origin: "javascript:alert(1)" }), false)
  assert.equal(
    requestIsTrusted({ origin: "http://localhost:3000", host: "localhost:3000", forwardedHost: null, requestedWith: "admin-login" }),
    true
  )
})

test("ningún parámetro de retorno sale del panel", () => {
  assert.equal(safeAdminRedirect("https://evil.example"), "/admin")
  assert.equal(safeAdminRedirect("//evil.example"), "/admin")
  assert.equal(safeAdminRedirect("/admin/personal"), "/admin")
  assert.equal(safeAdminRedirect(undefined), "/admin")
})

test("las rutas del panel exigen sesión y la sección que corresponde", () => {
  const layout = text("src/app/admin/(panel)/layout.tsx")
  assert.match(layout, /redirect\("\/admin\/login"\)/)
  const pages = {
    "src/app/admin/(panel)/page.tsx": "inicio",
    "src/app/admin/(panel)/reservas/page.tsx": "reservas",
    "src/app/admin/(panel)/reservas/disponibilidad/page.tsx": "reservas",
    "src/app/admin/(panel)/reservas/historial/page.tsx": "reservas",
    "src/app/admin/(panel)/mesas/page.tsx": "mesas",
    "src/app/admin/(panel)/carta/page.tsx": "carta",
    "src/app/admin/(panel)/configuracion/page.tsx": "configuracion",
    "src/app/admin/(panel)/personal/page.tsx": "personal",
    "src/app/admin/(panel)/atencion/page.tsx": "atencion",
    "src/app/admin/(panel)/metricas/page.tsx": "metricas",
  }
  for (const [path, section] of Object.entries(pages)) {
    assert.match(text(path), new RegExp(`requireSection\\("${section}"\\)`))
  }
  const history = text("src/app/admin/(panel)/reservas/historial/page.tsx")
  assert.match(history, /robots: \{ index: false, follow: false \}/)
  assert.doesNotMatch(history, /customerEmail|mailto:/)
  assert.doesNotMatch(text("src/lib/auth/permissions.ts"), /historial/)
  assert.doesNotMatch(text("src/components/features/admin/admin-frame.tsx"), /historial/)
  const frame = text("src/components/features/admin/admin-frame.tsx")
  const hub = text("src/app/admin/establecimientos/page.tsx")
  assert.doesNotMatch(layout, /createSessionCookie|setCustomUserClaims|createStaffSession/)
  assert.doesNotMatch(layout, /showEstablishmentHub/)
  assert.match(frame, /showChangeLocal=\{showEstablishmentHub\}/)
  assert.match(hub, /redirect\(homeForRole\(session\.role\)\)/)
  assert.doesNotMatch(hub, /EstablishmentHub/)
  assert.match(text("src/lib/auth/permissions.ts"), /loginLandingForRole/)
  assert.equal(loginLandingForRole("superadmin"), "/admin")
  assert.equal(loginLandingForRole("admin"), "/admin")
  assert.equal(loginLandingForRole("mesero"), "/admin/atencion")
  assert.equal(homeForRole("superadmin"), "/admin")
  assert.equal(casaAdminEnabled({}), false)
  assert.equal(casaAdminEnabled({ PIU_CASA_PRODUCTION: "off" }), false)
  assert.equal(casaAdminEnabled({ PIU_CASA_PRODUCTION: "on" }), true)
  assert.doesNotMatch(text("src/app/admin/session/route.ts"), /linkCasaSessionFromStaff/)
  assert.match(text("src/server/casa/authorization/session.ts"), /if \(!casaAdminEnabled\(\)\) return null/)
  assert.doesNotMatch(text("src/server/maintenance/access.ts"), /readCasaSession/)
  assert.doesNotMatch(text("src/app/api/admin/maintenance/route.ts"), /readCasaSession/)
  assert.doesNotMatch(text("src/components/features/admin/maintenance-site-control.tsx"), /Casa PIÙ/)
  assert.match(text("src/server/casa/authorization/panel.ts"), /redirectAwayFromClosedCasaAdmin/)
  assert.match(text("apphosting.yaml"), /PIU_CASA_PRODUCTION[\s\S]*value: "off"/)
  assert.match(text("apphosting.yaml"), /PIU_CASA_RESERVATIONS_WRITES[\s\S]*value: "off"/)
  assert.match(text("apphosting.yaml"), /PIU_CASA_RESERVATION_STATUS[\s\S]*value: "off"/)
  assert.match(text("apphosting.yaml"), /PIU_CASA_RESERVATION_EMAILS[\s\S]*value: "off"/)
  assert.equal(casaPeriodicBackupEnabled({}), false)
  assert.equal(casaPeriodicBackupEnabled({ PIU_CASA_PRODUCTION: "on" }), true)
  assert.equal(casaBackgroundJobsEnabled({ GCLOUD_PROJECT: "piu-pizza-cl" }), false)
  assert.equal(
    casaReservationWritesEnabled({
      PIU_CASA_RESERVATIONS_WRITES: "on",
      PIU_CASA_PRODUCTION: "off",
      GCLOUD_PROJECT: "piu-pizza-cl",
      PIU_FIREBASE_DATA: "on",
    }),
    false,
  )
  assert.equal(
    casaReservationStatusEnabled({
      PIU_CASA_RESERVATION_STATUS: "on",
      PIU_CASA_PRODUCTION: "off",
      GCLOUD_PROJECT: "piu-pizza-cl",
      PIU_FIREBASE_DATA: "on",
    }),
    false,
  )
  assert.match(text("src/middleware.ts"), /not_image_casa_piu/)
  assert.match(text("storage.rules"), /match \/casa-products\/\{productId\}\/\{file\} \{\n      allow read: if false;/)
  assert.equal(canViewSection("admin", "reservas"), true)
  assert.equal(canViewSection("superadmin", "reservas"), true)
  assert.equal(readStaffRole("invitado"), null)
})

test("el ingreso no guarda secretos ni ofrece crear cuenta", () => {
  const form = text("src/components/features/admin/login-form.tsx")
  assert.match(form, /inMemoryPersistence/)
  assert.match(form, /signOut/)
  assert.doesNotMatch(form, /localStorage/)
  assert.doesNotMatch(form, /Crear cuenta/)
  assert.doesNotMatch(form, /sessionStorage/)
})

test("el login no expone cuentas ni contraseñas de ensayo", () => {
  const forbidden = ["propietario.local@piu.test", "clave-ficticia", "EmulatorLoginHint", "pnpm seed:local", "pnpm emulators:local"]
  const loginPaths = [
    "src/components/features/admin/login-form.tsx",
    "src/components/features/casa/admin/login-form.tsx",
    "src/app/admin/login/page.tsx",
    "src/app/casa-admin/login/page.tsx",
  ]
  for (const path of loginPaths) {
    const source = text(path)
    for (const needle of forbidden) {
      assert.equal(source.includes(needle), false, `${path} contiene ${needle}`)
    }
  }
  assert.equal(existsSync(join(root, "src/components/features/admin/emulator-login-hint.tsx")), false)
})

test("la cookie es httpOnly y el panel no se cachea", () => {
  const session = text("src/server/auth/session.ts")
  assert.match(session, /httpOnly: true/)
  assert.match(session, /sameSite: "lax"/)
  assert.match(session, /NODE_ENV === "production" && !emulator/)
  assert.match(session, /FIREBASE_AUTH_EMULATOR_HOST/)
  assert.match(session, /verifyIdToken\(idToken, true\)/)
  assert.match(session, /verifySessionCookie\(value, true\)/)
  assert.match(session, /decideStaffSession/)
  assert.match(session, /liveStaffSession/)
  assert.match(text("src/server/auth/live-session.ts"), /getUser\(/)
  assert.match(text("src/server/auth/live-session.ts"), /user\.disabled/)
  const headers = text("next.config.ts")
  assert.match(headers, /\/admin\/:path\*/)
  assert.match(headers, /private, no-store/)
})

test("el endpoint no acepta rol ni un destino en la URL", () => {
  const route = text("src/app/admin/session/route.ts")
  assert.match(route, /requestIsTrusted/)
  assert.match(route, /\.strict\(\)/)
  assert.match(route, /idToken: z\.string\(\)/)
  assert.doesNotMatch(route, /searchParams/)
  assert.doesNotMatch(route, /console\.(log|info|error|debug)/)
  assert.match(route, /clearTeamSessions/)
  assert.doesNotMatch(text("src/server/auth/team-sessions.ts"), /revokeRefreshTokens/)
})

test("el inicio no inventa métricas ni lee Firestore", () => {
  const page = text("src/app/admin/(panel)/page.tsx")
  const view = text("src/components/features/admin/admin-dashboard.tsx")
  assert.match(view, /La recepción de reservas sigue desactivada/)
  assert.doesNotMatch(page, /getFirestore|firebase-admin/)
  assert.doesNotMatch(page + view, /\b\d+\s+reservas\b/i)
})

test("el alta por invitación activa el rol guardado y no publica el secreto", () => {
  const service = text("src/server/staff/invitations.ts")
  const join = text("src/components/features/admin/staff/join-form.tsx")
  const route = text("src/app/api/admin/join/route.ts")
  assert.match(service, /status: "active"/)
  assert.match(service, /setCustomUserClaims/)
  assert.match(service, /parsed\.data\.role/)
  assert.doesNotMatch(service, /updateUser/)
  assert.doesNotMatch(route, /role:/)
  assert.match(join, /Ya puedes entrar/)
  assert.doesNotMatch(join, /setCustomUserClaims|intendedRole/)
  assert.match(text("src/components/features/admin/login-form.tsx"), /Tu cuenta está pendiente de aprobación/)
  assert.match(text("src/app/admin/session/route.ts"), /pending: true/)
  assert.match(text("src/app/admin/unirse/page.tsx"), /Cuenta de equipo/)
  assert.doesNotMatch(text("src/app/admin/unirse/page.tsx"), /requireSection/)
})

test("el primer superadmin conserva los otros claims", () => {
  const script = text("scripts/bootstrap-superadmin.mjs")
  assert.match(script, /\.\.\.existing\.customClaims/)
  assert.match(text("src/server/auth/claims.ts"), /\.\.\.user\.customClaims/)
  assert.match(text("src/server/auth/claims.ts"), /revokeRefreshTokens\(targetUid\)[\s\S]*setCustomUserClaims/)
})
