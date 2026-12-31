import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))

function walk(dir) {
  const files = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) files.push(...walk(path))
    else if (/\.(ts|tsx|mjs|js)$/.test(entry)) files.push(path)
  }
  return files
}

function text(path) {
  return readFileSync(path, "utf8")
}

function rel(file) {
  return file.slice(root.length).replaceAll("\\", "/")
}

test("el sitio público no importa Firebase ni el servidor", () => {
  const dirs = ["src/app", "src/components"].map((dir) => join(root, dir))
  const offenders = []
  for (const file of dirs.flatMap((dir) => walk(dir))) {
    const source = text(file)
    const path = rel(file)
    const loginForm = path.endsWith("src/components/features/admin/login-form.tsx")
    const casaLoginForm = path.endsWith("src/components/features/casa/admin/login-form.tsx")
    const joinForm = path.endsWith("src/components/features/admin/staff/join-form.tsx")
    const casaAdminPage = path.includes("src/app/casa-admin/")
    const adminPage = path.includes("src/app/admin/")
    const reservationApi =
      path.includes("src/app/api/reservations/") ||
      path.endsWith("src/app/api/reservations/cancel/route.ts") ||
      path.includes("src/app/api/admin/reservations/") ||
      path.includes("src/app/api/admin/service/") ||
      path.endsWith("src/app/api/admin/maintenance/route.ts")
    const catalogServer =
      path.endsWith("src/app/page.tsx") ||
      path.endsWith("src/app/restaurante/page.tsx") ||
      path.endsWith("src/components/features/home/public-home-page.tsx") ||
      path.endsWith("src/app/carta/page.tsx") ||
      path.endsWith("src/app/casa/carta/page.tsx") ||
      path.endsWith("src/components/casa/casa-home.tsx") ||
      path.includes("src/app/api/admin/catalog/") ||
      path.includes("src/app/api/admin/tables/")
    const staffApi = path.includes("src/app/api/admin/staff/") || path.includes("src/app/api/admin/join/")
    const cartaVisitApi = path.endsWith("src/app/api/carta/visita/route.ts") || path.endsWith("src/app/api/visitas/route.ts")
    const casaPreviewApi =
      path.endsWith("src/app/api/casa/visitas/route.ts") ||
      path.endsWith("src/app/api/casa/reminders/route.ts") ||
      path.endsWith("src/app/api/casa/reservations/route.ts") ||
      path.endsWith("src/app/api/casa/reservations/status/route.ts") ||
      path.endsWith("src/app/api/casa/reservations/cancel/route.ts") ||
      path.endsWith("src/app/api/casa/admin/tables/route.ts") ||
      path.includes("src/app/api/casa/admin/reservations/") ||
      path.includes("src/app/api/casa/demo/")
    const publicHours =
      path.endsWith("src/components/features/layout/public-site-footer.tsx") ||
      path.endsWith("src/components/features/home/visit-section.tsx") ||
      path.endsWith("src/components/features/reservations/reservation-header.tsx") ||
      path.endsWith("src/components/features/casa/reservations/casa-reservation-header.tsx")
    const maintenanceGate = path.endsWith("src/components/features/layout/site-access.tsx")
    const casaOwnerDuringMaintenance = path.endsWith("src/app/casa/layout.tsx")
    if (/from ["']firebase-admin/.test(source)) offenders.push(path)
    if (
      /from ["'](firebase(?:\/[^"']*)?|@\/lib\/firebase)/.test(source) &&
      !loginForm &&
      !casaLoginForm &&
      !joinForm &&
      !adminPage &&
      !casaAdminPage
    ) {
      offenders.push(path)
    }
    if (
      /from ["']@\/server\//.test(source) &&
      !adminPage &&
      !casaAdminPage &&
      !reservationApi &&
      !catalogServer &&
      !staffApi &&
      !cartaVisitApi &&
      !casaPreviewApi &&
      !publicHours &&
      !maintenanceGate &&
      !casaOwnerDuringMaintenance
    ) {
      offenders.push(path)
    }
  }
  assert.deepEqual(offenders, [])
})

test("el código de cliente no importa el Admin SDK", () => {
  const files = walk(join(root, "src/lib"))
  const offenders = files.filter((file) => text(file).includes("firebase-admin"))
  assert.deepEqual(offenders, [])
})

test("el servidor marca server-only y no queda expuesto como acción", () => {
  const files = walk(join(root, "src/server")).filter((file) => file.endsWith(".ts"))
  const missing = files.filter((file) => !text(file).startsWith('import "server-only"'))
  const actions = files.filter((file) => text(file).includes('"use server"'))
  assert.deepEqual(missing, [])
  assert.deepEqual(actions, [])
})

test("las reglas no abren escritura pública", () => {
  const rules = text(join(root, "firestore.rules"))
  const active = rules
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n")
  assert.equal(active.includes("allow read, write: if true"), false)
  assert.equal(active.includes("allow write: if true"), false)
  assert.match(active, /match \/reservations\/\{reservationId\}/)
})

test("la burbuja de ayuda ofrece los dos locales y reservas sigue en el restaurante", () => {
  const site = text(join(root, "src/lib/site.ts"))
  assert.match(site, /56927214013/)
  assert.match(site, /Casa Più/)
  assert.match(site, /Restaurant Più Pizzas/)
  assert.match(site, /restaurantWhatsappPhone = "56928873619"/)
  assert.match(site, /whatsappHref = `https:\/\/wa\.me\/\$\{restaurantWhatsappPhone\}/)
  const bubble = text(join(root, "src/components/features/layout/floating-whatsapp.tsx"))
  assert.match(bubble, /whatsappVenues/)
  assert.equal(bubble.includes("56928873619"), false)
  const publicBubble = text(join(root, "src/components/features/layout/public-floating-whatsapp.tsx"))
  assert.match(publicBubble, /publicWhatsappVenues/)
  const form = text(join(root, "src/components/features/reservations/reservation-form.tsx"))
  assert.match(form, /56928873619/)
})

test("el inicio público es el Restaurant y Casa queda fuera del sitemap si está apagada", () => {
  assert.match(text(join(root, "src/app/page.tsx")), /PublicHomePage/)
  assert.match(text(join(root, "src/app/experiencias/page.tsx")), /redirect\("\/"\)/)
  assert.match(text(join(root, "src/app/restaurante/page.tsx")), /redirect\("\/"\)/)
  assert.match(text(join(root, "src/app/casa/layout.tsx")), /redirect\("\/"\)/)
  assert.match(text(join(root, "src/app/sitemap.ts")), /casaPublicSiteEnabled/)
  assert.match(text(join(root, "src/lib/public-venues.ts")), /casaPublicSiteEnabled/)
  assert.match(text(join(root, "src/app/api/casa/reservations/route.ts")), /casaPublicClosedResponse/)
})

test("el acceso a datos nace apagado", () => {
  const source = text(join(root, "src/lib/firebase/access.ts"))
  assert.match(source, /PIU_FIREBASE_DATA === "on"/)
  assert.match(source, /FIRESTORE_EMULATOR_HOST/)
})
