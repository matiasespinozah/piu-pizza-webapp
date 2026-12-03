import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { CasaDataError } from "@/lib/casa/errors"
import {
  casaCollectionPath,
  casaCollections,
  casaDayPath,
  casaDocumentPath,
  casaHoldPath,
  requireCasaCollection,
} from "@/lib/casa/locations"
import { requireCasaBranch, requireDocumentId } from "@/lib/casa/ids"
import { assertCasaReadyForOperations, casaBranchSnapshot, casaPendingConfiguration } from "@/lib/casa/state"
import { assertCasaAuthTarget, assertCasaDataTarget, casaProductionEnabled } from "@/lib/casa/target"
import { parseCasaFixture } from "@/lib/casa/contracts"
import { collections } from "@/lib/firebase/model"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

const operational = [
  "src/server/reservations/service.ts",
  "src/server/reservations/service-desk.ts",
  "src/server/operations/service.ts",
  "src/server/dal/catalog.ts",
  "src/server/catalog/publish.ts",
  "src/server/auth/authorization.ts",
  "src/server/auth/claims.ts",
  "src/app/page.tsx",
  "src/app/carta/page.tsx",
  "src/app/reservas/page.tsx",
  "src/app/admin/(panel)/page.tsx",
  "functions/src/index.ts",
]

test("todas las rutas de Casa cuelgan de branches/casa-piu y no de una colección raíz", () => {
  const roots = new Set(Object.values(collections))
  for (const collection of casaCollections) {
    const path = casaCollectionPath(collection)
    assert.equal(path, `branches/casa-piu/${collection}`)
    assert.equal(roots.has(path.split("/")[0]), false)
    const documentId =
      collection === "settings"
        ? "operations"
        : collection === "catalog"
          ? "public"
          : collection === "reservationDays" || collection === "metricsDays" || collection === "metricsCarta"
            ? "2026-12-02"
            : collection === "reservationHolds"
              ? "2026-12-02_zona-prueba"
              : collection === "coordination"
                ? "operations"
                : "abc123"
    const document = casaDocumentPath(collection, documentId)
    assert.equal(document.startsWith("branches/casa-piu/"), true)
    assert.equal(document.split("/").length, 4)
  }
  assert.equal(casaDayPath("2026-12-02"), "branches/casa-piu/reservationDays/2026-12-02")
  assert.equal(casaHoldPath("2026-12-02", "zona-prueba"), "branches/casa-piu/reservationHolds/2026-12-02_zona-prueba")
})

test("un identificador manipulado no sale del árbol ni apunta a Restaurant", () => {
  const escapes = ["../reservations", "..", "a/b", "a\\b", "%2Freservations", "reservations/../x", "casa-piu/reservations", "", "  ", " id", "id ", ".hidden", "con espacio"]
  for (const value of escapes) {
    assert.throws(() => requireDocumentId(value), CasaDataError)
    assert.throws(() => casaDocumentPath("reservations", value), CasaDataError)
  }
  assert.throws(() => requireCasaBranch("restaurant"), (error) => error instanceof CasaDataError && error.code === "wrong-branch")
  assert.throws(() => requireCasaBranch("casa-piu/reservations"), (error) => error.code === "wrong-branch")
  assert.throws(() => requireCasaCollection("reservations/../tables"), (error) => error.code === "unknown-collection")
  assert.throws(() => requireCasaCollection("../../reservations"), (error) => error.code === "unknown-collection")
  assert.throws(() => casaDocumentPath("settings", "public"), (error) => error.code === "invalid-id")
  assert.throws(() => casaDocumentPath("catalog", "operations"), (error) => error.code === "invalid-id")
  assert.throws(() => casaDayPath("02-12-2026"), CasaDataError)
  assert.throws(() => casaHoldPath("2026-12-02", "../salon"), CasaDataError)
})

test("Casa sigue apagada, sin configuración, y no usa Restaurant como respaldo", () => {
  const casa = casaBranchSnapshot()
  assert.equal(casa.id, "casa-piu")
  assert.equal(casa.status, "disabled")
  assert.equal(casa.operations, "unconfigured")
  assert.equal(casa.publicReservations, false)
  assert.equal(casa.publicCatalog, false)
  assert.deepEqual(casa.configuration, casaPendingConfiguration)
  for (const value of Object.values(casa.configuration)) assert.equal(value, null)
  assert.throws(() => assertCasaReadyForOperations(), (error) => error instanceof CasaDataError && error.code === "disabled")
  assert.throws(
    () => parseCasaFixture("settings", { timeZone: "America/Santiago", maxParty: { salon: 15, terrace: 20 } }),
    (error) => error instanceof CasaDataError && error.code === "invalid-document",
  )
})

test("sin emulador local de proyecto demo el acceso queda bloqueado", () => {
  assert.throws(() => assertCasaDataTarget({}), (error) => error.code === "production-blocked")
  assert.throws(
    () => assertCasaDataTarget({ FIRESTORE_EMULATOR_HOST: "firestore.googleapis.com:443", GCLOUD_PROJECT: "demo-piu-pizza" }),
    (error) => error.code === "production-blocked",
  )
  assert.throws(
    () => assertCasaDataTarget({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", GCLOUD_PROJECT: "piu-pizza-cl" }),
    (error) => error.code === "production-blocked",
  )
  assert.throws(
    () => assertCasaDataTarget({ PIU_FIREBASE_DATA: "on", GCLOUD_PROJECT: "demo-piu-pizza" }),
    (error) => error.code === "production-blocked",
  )
  assert.deepEqual(assertCasaDataTarget({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", GCLOUD_PROJECT: "demo-piu-pizza" }), {
    host: "127.0.0.1:8080",
    project: "demo-piu-pizza",
    mode: "emulator",
  })
  assert.equal(casaProductionEnabled({}), false)
  assert.equal(casaProductionEnabled({ PIU_CASA_PRODUCTION: "on", GCLOUD_PROJECT: "piu-pizza-cl" }), true)
  assert.equal(
    casaProductionEnabled({ PIU_CASA_PRODUCTION: "on", GCLOUD_PROJECT: "piu-pizza-cl", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" }),
    false,
  )
  assert.deepEqual(assertCasaDataTarget({ PIU_CASA_PRODUCTION: "on", GCLOUD_PROJECT: "piu-pizza-cl", NODE_ENV: "production" }), {
    host: "",
    project: "piu-pizza-cl",
    mode: "production",
  })
  assert.equal(assertCasaAuthTarget({ PIU_CASA_PRODUCTION: "on", GCLOUD_PROJECT: "piu-pizza-cl", NODE_ENV: "production", PIU_FIREBASE_DATA: "on" }).mode, "production")
  assert.throws(
    () => assertCasaDataTarget({ PIU_CASA_PRODUCTION: "on", GCLOUD_PROJECT: "otro" }),
    (error) => error.code === "production-blocked",
  )
})

test("los módulos operativos no importan Casa ni el registro, y la capa nueva no usa el modelo de Restaurant", () => {
  for (const path of operational) {
    const source = text(path)
    assert.equal(source.includes("@/lib/casa"), false, path)
    assert.equal(source.includes("@/server/casa"), false, path)
    assert.equal(source.includes("@/lib/branches"), false, path)
  }
  const locations = text("src/lib/casa/locations.ts")
  const store = text("src/server/casa/store.ts")
  assert.equal(locations.includes("@/lib/firebase/model"), false)
  assert.equal(store.includes("@/lib/firebase/model"), false)
  assert.equal(store.includes('collection("reservations")'), false)
  assert.equal(store.includes('collection("tables")'), false)
  assert.match(store, /collection\("branches"\)/)
  assert.match(store, /doc\("casa-piu"\)/)
})
