import test from "node:test"
import assert from "node:assert/strict"

import { CasaDataError } from "@/lib/casa/errors"
import { casaDocumentPath } from "@/lib/casa/locations"
import { readCasaDocument, writeCasaFixture } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"
import { resetCasaBranch } from "@/server/casa/testing/reset"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Estas pruebas solo corren dentro del emulador. No hay fallback a producción.")
assert.match(process.env.FIRESTORE_EMULATOR_HOST, /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.GCLOUD_PROJECT, "piu-pizza-cl")

const reservation = {
  fixture: true,
  purpose: "test",
  date: "2026-12-02",
  preferredTime: "20:00",
  partySize: 2,
  zoneId: "zona-prueba",
  customerName: "Cliente de prueba",
  customerPhone: "+56911111111",
  notes: "",
  status: "pending",
}

test("una escritura de Casa no pisa un documento de Restaurant con el mismo id", async () => {
  await resetCasaBranch()
  const db = getDb()
  const shared = "mismo-id"
  await db.collection("reservations").doc(shared).set({ marker: "restaurant" })
  await db.collection("reservationDays").doc("2026-12-02").set({ marker: "restaurant" })
  await db.collection("reservationHolds").doc("2026-12-02_zona-prueba").set({ marker: "restaurant" })
  await db.collection("catalog").doc("public").set({ marker: "restaurant" })

  const reservationPath = await writeCasaFixture("reservations", shared, reservation)
  const dayPath = await writeCasaFixture("reservationDays", "2026-12-02", {
    fixture: true,
    purpose: "test",
    date: "2026-12-02",
    closed: null,
    hours: null,
    capacity: null,
  })
  const holdPath = await writeCasaFixture("reservationHolds", "2026-12-02_zona-prueba", {
    fixture: true,
    purpose: "test",
    date: "2026-12-02",
    zoneId: "zona-prueba",
    covers: 2,
  })
  const catalogPath = await writeCasaFixture("catalog", "public", {
    fixture: true,
    purpose: "test",
    configured: false,
    categories: null,
    products: null,
  })

  assert.equal(reservationPath, "branches/casa-piu/reservations/mismo-id")
  assert.equal(dayPath, casaDocumentPath("reservationDays", "2026-12-02"))
  assert.equal(holdPath, "branches/casa-piu/reservationHolds/2026-12-02_zona-prueba")
  assert.equal(catalogPath, "branches/casa-piu/catalog/public")

  assert.equal((await db.collection("reservations").doc(shared).get()).data().marker, "restaurant")
  assert.equal((await db.collection("reservationDays").doc("2026-12-02").get()).data().marker, "restaurant")
  assert.equal((await db.collection("reservationHolds").doc("2026-12-02_zona-prueba").get()).data().marker, "restaurant")
  assert.equal((await db.collection("catalog").doc("public").get()).data().marker, "restaurant")

  const casaReservation = await readCasaDocument("reservations", shared)
  assert.equal(casaReservation.customerName, "Cliente de prueba")
  assert.equal(casaReservation.marker, undefined)
  const casaDay = await readCasaDocument("reservationDays", "2026-12-02")
  assert.equal(casaDay.hours, null)
  assert.equal(casaDay.marker, undefined)
  const rootInsideCasa = await db.collection("branches").doc("casa-piu").collection("reservations").where("marker", "==", "restaurant").limit(5).get()
  assert.equal(rootInsideCasa.size, 0)
})

test("una operación inválida se rechaza y no modifica Restaurant", async () => {
  const db = getDb()
  await db.collection("reservations").doc("intacto").set({ marker: "restaurant" })
  const before = (await db.collection("reservations").doc("intacto").get()).data()
  await assert.rejects(() => writeCasaFixture("reservations", "../reservations/intacto", reservation), (error) => error instanceof CasaDataError && error.code === "escape")
  await assert.rejects(() => writeCasaFixture("no-existe", "abc", reservation), (error) => error instanceof CasaDataError && error.code === "unknown-collection")
  await assert.rejects(
    () => writeCasaFixture("reservations", "otro-id", { marker: "restaurant" }),
    (error) => error instanceof CasaDataError && error.code === "invalid-document",
  )
  assert.deepEqual((await db.collection("reservations").doc("intacto").get()).data(), before)
  assert.equal(await readCasaDocument("reservations", "no-escrito"), null)
})
