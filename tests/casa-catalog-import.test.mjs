import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { parseCasaCatalogProduct } from "@/lib/casa/catalog"
import { diffCasaCatalogImport } from "@/lib/casa/catalog-import-diff"
import { productDraftForImport } from "@/lib/casa/catalog-import-merge"
import { expectedCategories, expectedProducts, planCasaCatalogImport } from "@/lib/casa/catalog-import-plan"

const catalogPath = new URL("../data/catalog/carta_casa_piu.json", import.meta.url)

test("carta Casa PIÙ trae 9 categorías y 73 productos publicables", () => {
  const raw = JSON.parse(readFileSync(catalogPath, "utf8"))
  const plan = planCasaCatalogImport(raw)
  assert.equal(plan.categories.length, expectedCategories)
  assert.equal(plan.products.length, expectedProducts)
  assert.equal(plan.validation.excludedCategories, 3)
  assert.equal(plan.validation.sourceUnavailableProducts, 2)
  assert.ok(plan.products.every((item) => item.availability === "available"))
  assert.ok(plan.products.every((item) => item.active && item.isVisible))
  assert.ok(plan.validation.productsWithVariantHints >= 1)
  assert.equal(new Set(plan.products.map((item) => item.id)).size, expectedProducts)
  assert.equal(new Set(plan.categories.map((item) => item.id)).size, expectedCategories)
  assert.ok(plan.products.every((item) => item.priceClp >= 0))
  assert.ok(plan.products.every((item) => item.description.length <= 500))
  assert.ok(plan.products.every((item) => plan.categories.some((category) => category.id === item.categoryId)))
})

test("reimportación conserva precio, visibilidad y disponibilidad del personal", () => {
  const raw = JSON.parse(readFileSync(catalogPath, "utf8"))
  const plan = planCasaCatalogImport(raw)
  const draft = plan.products[0]
  const stamp = "2026-12-06T12:00:00.000Z"
  const stored = parseCasaCatalogProduct({
    fixture: true,
    purpose: "test",
    categoryId: draft.categoryId,
    name: draft.name,
    description: draft.description,
    priceClp: 4242,
    imageUrl: null,
    availability: "unavailable",
    isFeatured: true,
    active: false,
    isVisible: false,
    sortOrder: draft.sortOrder,
    createdAt: stamp,
    updatedAt: stamp,
  })
  const merged = productDraftForImport(draft, stored)
  assert.equal(merged.priceClp, 4242)
  assert.equal(merged.availability, "unavailable")
  assert.equal(merged.active, false)
  assert.equal(merged.isVisible, false)
  assert.equal(merged.isFeatured, true)
  assert.equal(merged.name, draft.name)
})

test("la vista previa marca todo como nuevo si Firestore está vacío", () => {
  const raw = JSON.parse(readFileSync(catalogPath, "utf8"))
  const plan = planCasaCatalogImport(raw)
  const diff = diffCasaCatalogImport(plan, new Map(), new Map())
  assert.equal(diff.totals.categoriesCreate, expectedCategories)
  assert.equal(diff.totals.productsCreate, expectedProducts)
  assert.equal(diff.totals.categoriesDeactivate, 0)
})