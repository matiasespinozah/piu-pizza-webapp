import test from "node:test"
import assert from "node:assert/strict"

import { CasaDataError } from "@/lib/casa/errors"
import { createCasaCategory, createCasaProduct, publishCasaCatalog, updateCasaProduct } from "@/server/casa/catalog/service"
import { getDb } from "@/server/firebase/firestore"

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Estas pruebas solo corren dentro del emulador. No hay fallback a producción.")
assert.match(process.env.FIRESTORE_EMULATOR_HOST, /^(127\.0\.0\.1|localhost):\d+$/)
assert.equal(process.env.GCLOUD_PROJECT, "demo-piu-pizza")
assert.notEqual(process.env.GCLOUD_PROJECT, "piu-pizza-cl")

const stamp = "2026-12-02T18:00:00.000Z"

function category(name, sortOrder = 1) {
  return {
    slug: name,
    name,
    description: null,
    sortOrder,
    active: true,
    isVisible: true,
    createdAt: stamp,
    updatedAt: stamp,
  }
}

function product(categoryId, name, priceClp) {
  return {
    categoryId,
    name,
    description: "Dato de prueba.",
    priceClp,
    active: true,
    availability: "available",
    isFeatured: false,
    isVisible: true,
    sortOrder: 1,
    createdAt: stamp,
    updatedAt: stamp,
  }
}

test("la carta de Casa no pisa productos, categorías ni el catálogo de Restaurant", async () => {
  const { resetCasaBranch } = await import("@/server/casa/testing/reset")
  await resetCasaBranch()
  const db = getDb()
  await db.collection("products").doc("mismo-id").set({ marker: "restaurant", priceClp: 16900 })
  await db.collection("categories").doc("pizzas").set({ marker: "restaurant", name: "Pizzas" })
  await db.collection("catalog").doc("public").set({ marker: "restaurant" })

  await createCasaCategory("mismo-id", category("Prueba horno"))
  await createCasaCategory("prueba-mesa", category("Prueba mesa", 2))
  await createCasaProduct("mismo-id", product("mismo-id", "Prueba alfa", 1000))
  await updateCasaProduct("mismo-id", { priceClp: 1500 })
  await updateCasaProduct("mismo-id", { isVisible: false, active: false })
  await updateCasaProduct("mismo-id", { isVisible: true, active: true, priceClp: 1500 })
  const published = await publishCasaCatalog()

  assert.equal(published, "branches/casa-piu/catalog/public")
  assert.equal((await db.collection("products").doc("mismo-id").get()).data().priceClp, 16900)
  assert.equal((await db.collection("products").doc("mismo-id").get()).data().marker, "restaurant")
  assert.equal((await db.collection("categories").doc("pizzas").get()).data().marker, "restaurant")
  assert.equal((await db.collection("catalog").doc("public").get()).data().marker, "restaurant")

  const casaProduct = await db.collection("branches").doc("casa-piu").collection("products").doc("mismo-id").get()
  assert.equal(casaProduct.data().priceClp, 1500)
  assert.equal(casaProduct.data().name, "Prueba alfa")
  const casaCatalog = await db.collection("branches").doc("casa-piu").collection("catalog").doc("public").get()
  assert.equal(casaCatalog.data().products[0].priceClp, 1500)
  assert.equal(casaCatalog.data().products.some((item) => item.name === "Americana"), false)
})

test("una categoría de Restaurant y una publicación inválida no cruzan datos", async () => {
  const { resetCasaBranch } = await import("@/server/casa/testing/reset")
  await resetCasaBranch()
  const db = getDb()
  await db.collection("catalog").doc("public").set({ marker: "restaurant" })
  const before = (await db.collection("catalog").doc("public").get()).data()

  await assert.rejects(() => createCasaProduct("intruso", product("pizzas", "Prueba intrusa", 1000)), (error) => error instanceof CasaDataError)
  await assert.rejects(() => createCasaProduct("../products/mismo-id", product("mismo-id", "Prueba", 1000)), (error) => error instanceof CasaDataError)

  await db.collection("branches").doc("casa-piu").collection("products").doc("roto").set({
    fixture: true,
    purpose: "test",
    categoryId: "no-existe",
    name: "Prueba rota",
    description: "Dato de prueba.",
    priceClp: 1000,
    imageUrl: null,
    active: true,
    availability: "available",
    isFeatured: false,
    isVisible: true,
    sortOrder: 1,
    createdAt: stamp,
    updatedAt: stamp,
  })
  await assert.rejects(() => publishCasaCatalog(), (error) => error instanceof CasaDataError)
  assert.deepEqual((await db.collection("catalog").doc("public").get()).data(), before)
  assert.equal((await db.collection("products").doc("intruso").get()).exists, false)
})
