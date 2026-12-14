import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { parseCasaCatalogProduct, readPublishedCasaCatalog } from "@/lib/casa/catalog"
import { isUsableProductImageSrc } from "@/lib/product-image"
import { casaCatalogFixtureEnabled, casaFixtureProducts } from "@/lib/casa/catalog-fixture"
import { CasaDataError } from "@/lib/casa/errors"

function text(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
}

const stamp = "2026-12-02T18:00:00.000Z"
const category = {
  fixture: true,
  purpose: "test",
  slug: "prueba",
  name: "Prueba",
  description: null,
  sortOrder: 1,
  imageUrl: null,
  active: true,
  isVisible: true,
  createdAt: stamp,
  updatedAt: stamp,
}

test("un producto de Casa admite descripción vacía y foto en casa-products", () => {
  const parsed = parseCasaCatalogProduct({
    fixture: true,
    purpose: "test",
    categoryId: "cafeteria",
    name: "Agua",
    description: "",
    priceClp: 1500,
    active: true,
    imageUrl: "https://firebasestorage.googleapis.com/v0/b/piu-pizza-cl.firebasestorage.app/o/casa-products%2Fcafeteria--agua%2Fhash.webp?alt=media&token=1",
    availability: "available",
    isFeatured: false,
    isVisible: true,
    sortOrder: 1,
    createdAt: stamp,
    updatedAt: stamp,
  })
  assert.equal(parsed.description, "")
  assert.equal(parsed.imageUrl?.includes("casa-products"), true)
  assert.equal(
    isUsableProductImageSrc(
      "https://firebasestorage.googleapis.com/v0/b/piu-pizza-cl.firebasestorage.app/o/casa-products%2Fcafeteria--agua%2Fhash.webp?alt=media&token=1",
    ),
    true,
  )
  assert.equal(
    isUsableProductImageSrc("https://firebasestorage.googleapis.com/v0/b/demo/o/products%2Fabc%2Fhash.webp?alt=media&token=1"),
    true,
  )
})

test("un producto de prueba no acepta foto ni una categoría con ruta", () => {
  assert.throws(
    () =>
      parseCasaCatalogProduct({
        ...category,
        categoryId: "../categories/pizzas",
        name: "Prueba alfa",
        description: "Dato de prueba.",
        priceClp: 1000,
        availability: "available",
        isFeatured: false,
      }),
    (error) => error instanceof CasaDataError,
  )
  assert.equal(readPublishedCasaCatalog({ marker: "restaurant" }), null)
  assert.equal(
    readPublishedCasaCatalog({
      fixture: true,
      purpose: "test",
      configured: true,
      categories: [{ id: "solo-casa", slug: "solo-casa", name: "Prueba", description: null, sortOrder: 1 }],
      products: [
        {
          id: "ajeno",
          categoryId: "categoria-de-restaurant",
          name: "Prueba",
          description: "Dato de prueba.",
          priceClp: 1000,
          imageUrl: null,
          availability: "available",
          isFeatured: false,
          sortOrder: 1,
        },
      ],
    }),
    null,
  )
})

test("el fixture de la carta solo vive con la preview local y no usa platos reales", () => {
  assert.equal(casaCatalogFixtureEnabled({ NODE_ENV: "production", PIU_CASA_PREVIEW: "on", PIU_CASA_CATALOG_FIXTURE: "on" }), false)
  assert.equal(casaCatalogFixtureEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on" }), false)
  assert.equal(casaCatalogFixtureEnabled({ NODE_ENV: "development", PIU_CASA_PREVIEW: "on", PIU_CASA_CATALOG_FIXTURE: "on" }), true)
  assert.equal(casaFixtureProducts.every((item) => item.name.startsWith("Prueba")), true)
  assert.equal(casaFixtureProducts.every((item) => item.imageUrl === null), true)
})

test("la carta de Casa no lee el catálogo ni el medidor de Restaurant", () => {
  const page = text("src/app/casa/carta/page.tsx")
  const panel = text("src/components/casa/casa-carta-main-panel.tsx")
  const service = text("src/server/casa/catalog/service.ts")
  assert.equal(page.includes("getPublicCatalog"), false)
  assert.match(page, /CartaSeasonalProvider/)
  assert.equal(page.includes("CartaSideGarlands"), false)
  assert.equal(panel.includes("CartaVisitMeter"), false)
  assert.equal(panel.includes('VisitMeter surface="home"'), false)
  assert.match(panel, /<CasaVisitMeter surface="casa-carta" \/>/)
  assert.equal(service.includes("@/lib/firebase/model"), false)
  assert.equal(service.includes('getDb().collection("products")'), false)
  assert.equal(service.includes('getDb().collection("categories")'), false)
  assert.equal(service.includes('getDb().collection("catalog")'), false)
  assert.match(service, /collection\("branches"\)/)
  for (const path of ["src/app/carta/page.tsx", "src/server/catalog/publish.ts", "src/server/dal/catalog.ts", "src/app/api/admin/catalog/route.ts"]) {
    const source = text(path)
    assert.equal(source.includes("@/server/casa"), false, path)
    assert.equal(source.includes("@/lib/casa"), false, path)
  }
})
