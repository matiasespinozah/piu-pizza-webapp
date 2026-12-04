/**
 * Siembra cuentas y datos de prueba en el emulador demo-piu-pizza.
 * No toca piu-pizza-cl. Ejecutar con Auth y Firestore emulator encendidos.
 */
import { getAuth } from "firebase-admin/auth"

import { collections, settingsDocId } from "@/lib/firebase/model"
import { closedCasaDay } from "@/lib/casa/operations"
import { defaultOperationRules, operationsDocument } from "@/lib/reservations/operations"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import { commitCasaOperations } from "@/server/casa/operations/service"
import { runCasaCatalog } from "@/server/casa/admin/catalog"
import { verifyCasaIdToken } from "@/server/casa/authorization/identity"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

const password = "clave-ficticia-1"

const accounts = [
  { uid: "localOwner1", email: "propietario.local@piu.test", role: "superadmin", label: "Propietario (Casa + Restaurant)" },
  { uid: "localAdmin1", email: "admin.local@piu.test", role: "admin", label: "Admin Restaurant (sin Casa)" },
  { uid: "localWorker1", email: "trabajador.local@piu.test", role: null, label: "Sin rol (sin paneles)" },
]

function assertEmulator() {
  const fs = process.env.FIRESTORE_EMULATOR_HOST ?? ""
  const auth = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(fs) || !/^(127\.0\.0\.1|localhost):\d+$/.test(auth)) {
    throw new Error("Define FIRESTORE_EMULATOR_HOST y FIREBASE_AUTH_EMULATOR_HOST (emulador local).")
  }
  const project = process.env.GCLOUD_PROJECT || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ""
  if (project !== "demo-piu-pizza") {
    throw new Error(`GCLOUD_PROJECT debe ser demo-piu-pizza (ahora: ${project || "vacío"}).`)
  }
  if (project === "piu-pizza-cl" || process.env.PIU_FIREBASE_DATA === "on") {
    throw new Error("Refusing: no sembrar con proyecto real o PIU_FIREBASE_DATA=on.")
  }
}

function casaDay(open) {
  if (!open) return closedCasaDay()
  const window = { opensAt: "18:00", closesAt: "21:00" }
  return { closed: false, service: [window], reservations: [window] }
}

async function upsertUser(auth, { uid, email, role }) {
  try {
    await auth.deleteUser(uid)
  } catch {
    // aún no existe
  }
  await auth.createUser({ uid, email, password, emailVerified: true, displayName: email.split("@")[0] })
  if (role) await auth.setCustomUserClaims(uid, { role })
}

async function signIn(email) {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST
  const response = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(JSON.stringify(body))
  return verifyCasaIdToken(body.idToken)
}

async function seed() {
  assertEmulator()
  const auth = getAuth(getAdminApp())
  const db = getDb()

  for (const account of accounts) {
    await upsertUser(auth, account)
  }

  const stamp = new Date().toISOString()
  await db.collection(collections.staff).doc("localOwner1").set({
    status: "active",
    intendedRole: "superadmin",
    createdAt: stamp,
    updatedAt: stamp,
  })

  const rules = defaultOperationRules()
  await db.collection(collections.restaurantSettings).doc(settingsDocId).set(operationsDocument(rules))
  await db.collection("reservations").doc("local-seed-restaurant-marker").set({
    marker: "restaurant-only",
    purpose: "local-review",
    createdAt: stamp,
  })

  await resetCasaBranch()
  const owner = await signIn("propietario.local@piu.test")
  await commitCasaOperations({
    zones: [{ id: "zona-salon", input: { name: "Salón", description: null, sortOrder: 1, status: "active", onlineReservable: true } }],
    tables: [
      {
        id: "mesa-1",
        input: { zoneId: "zona-salon", label: "Mesa 1", seatsMin: 1, seatsMax: 4, active: true, onlineReservable: true, combinable: true, sortOrder: 1, notes: "" },
      },
      {
        id: "mesa-2",
        input: { zoneId: "zona-salon", label: "Mesa 2", seatsMin: 1, seatsMax: 6, active: true, onlineReservable: true, combinable: true, sortOrder: 2, notes: "" },
      },
    ],
    combinations: [],
    exceptions: [],
    blocks: [],
    settings: {
      timeZone: "America/Santiago",
      configured: true,
      availability: "ready",
      week: {
        mon: casaDay(false),
        tue: casaDay(true),
        wed: casaDay(false),
        thu: casaDay(false),
        fri: casaDay(false),
        sat: casaDay(false),
        sun: casaDay(false),
      },
      policies: { minLeadMinutes: 0, maxLeadDays: 60, durationMinutes: 90, slotMinutes: 30, minParty: 1, maxParty: 8, toleranceMinutes: 15, confirmation: "manual" },
      capacity: { operationalCovers: 10, onlineCovers: 10, walkInCovers: 0 },
    },
  })

  const today = todayIsoInSantiago()
  const casaReservations = db.collection("branches").doc("casa-piu").collection("reservations")
  await casaReservations.doc("demo-01").set({
    fixture: true,
    purpose: "test",
    date: today,
    createdAt: stamp,
    status: "pending",
    partySize: 2,
    publicCode: "CASA-DEMO01",
    start: "19:00",
    durationMinutes: 90,
    customerName: "Cliente Casa",
    customerPhone: "+56911111111",
    zoneId: "zona-salon",
    zoneName: "Salón",
    events: [{ type: "created", at: stamp }],
  })
  await db.collection("branches").doc("casa-piu").collection("reservations").doc("local-seed-casa-marker").set({
    marker: "casa-only",
    purpose: "local-review",
  })

  const categoryId = await runCasaCatalog(owner, { action: "category-create", name: "Pizzas", description: "Prueba local", sortOrder: 1 })
  await runCasaCatalog(owner, {
    action: "product-create",
    name: "Margarita demo",
    description: "Producto de prueba en emulador",
    priceClp: 12900,
    categoryId,
    availability: "available",
    isVisible: true,
    isFeatured: true,
    sortOrder: 1,
  })

  console.log("")
  console.log("=== Emulador listo para revisión manual ===")
  console.log("")
  console.log("Cuentas (contraseña para todas):", password)
  for (const account of accounts) {
    console.log(`  • ${account.email} — ${account.label}`)
  }
  console.log("")
  console.log("URLs con pnpm dev:emulator (http://localhost:3000):")
  console.log("  Restaurant login:  /admin/login")
  console.log("  Restaurant panel:  /admin")
  console.log("  Casa login:        /casa-admin/login")
  console.log("  Casa panel:        /casa-admin")
  console.log("  Selector público:  /experiencias")
  console.log("")
  console.log("Marcadores: reservations/local-seed-restaurant-marker (Restaurant)")
  console.log("            branches/casa-piu/reservations/local-seed-casa-marker (Casa)")
  console.log("")
}

await seed()