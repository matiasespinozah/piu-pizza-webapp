import "server-only"

import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { FieldPath, type DocumentData, type DocumentReference } from "firebase-admin/firestore"

import { projectPublicCatalog, assertPublicCatalogFits, type SourceCategory, type SourceProduct } from "@/lib/catalog/public-snapshot"
import { isCasaCatalogPhotoUrl } from "@/lib/casa/catalog/photos"
import { parseCasaCatalogCategory, parseCasaCatalogProduct } from "@/lib/casa/catalog"
import { diffCasaCatalogImport } from "@/lib/casa/catalog-import-diff"
import { categoryDraftForImport, productDraftForImport } from "@/lib/casa/catalog-import-merge"
import {
  CasaCatalogImportPlanError,
  casaCatalogImportAllowed,
  casaCatalogPreviewAllowed,
  planCasaCatalogImport,
} from "@/lib/casa/catalog-import-plan"
import { firebaseDataAccessEnabled } from "@/lib/firebase/access"
import { requireCasaBranch } from "@/lib/casa/ids"
import { getDb } from "@/server/firebase/firestore"

const catalogFile = resolve(process.cwd(), "data/catalog/carta_casa_piu.json")
const branchId = "casa-piu"
const readCap = 200

class CasaCatalogImportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "CasaCatalogImportError"
  }
}

function nowStamp() {
  return new Date().toISOString()
}

function casaRoot() {
  const db = getDb()
  requireCasaBranch(branchId)
  return db.collection("branches").doc(branchId)
}

function toCategoryDocument(
  draft: ReturnType<typeof planCasaCatalogImport>["categories"][number],
  stamp: string,
  createdAt?: string,
) {
  return parseCasaCatalogCategory({
    fixture: true,
    purpose: "test",
    slug: draft.slug,
    name: draft.name,
    description: draft.description,
    sortOrder: draft.sortOrder,
    imageUrl: null,
    active: draft.active,
    isVisible: draft.isVisible,
    createdAt: createdAt ?? stamp,
    updatedAt: stamp,
  })
}

function toProductDocument(
  draft: ReturnType<typeof planCasaCatalogImport>["products"][number],
  stamp: string,
  imageUrl: string | null,
  createdAt?: string,
) {
  return parseCasaCatalogProduct({
    fixture: true,
    purpose: "test",
    categoryId: draft.categoryId,
    name: draft.name,
    description: draft.description,
    priceClp: draft.priceClp,
    imageUrl,
    active: draft.active,
    availability: draft.availability,
    isFeatured: draft.isFeatured,
    isVisible: draft.isVisible,
    sortOrder: draft.sortOrder,
    createdAt: createdAt ?? stamp,
    updatedAt: stamp,
  })
}

function toSourceCategory(id: string, data: ReturnType<typeof parseCasaCatalogCategory>): SourceCategory {
  return { id, slug: data.slug, name: data.name, description: data.description, sortOrder: data.sortOrder, isVisible: data.active && data.isVisible }
}

function toSourceProduct(id: string, data: ReturnType<typeof parseCasaCatalogProduct>, categories: ReadonlySet<string>): SourceProduct {
  if (!categories.has(data.categoryId)) throw new CasaCatalogImportError("Categoría inexistente en la proyección.")
  return {
    id,
    categoryId: data.categoryId,
    name: data.name,
    description: data.description,
    priceClp: data.priceClp,
    imageUrl: data.imageUrl,
    availability: data.availability,
    isFeatured: data.isFeatured,
    isVisible: data.active && data.isVisible,
    sortOrder: data.sortOrder,
  }
}

async function publishCasaCatalogSnapshot(root: DocumentReference) {
  const db = getDb()
  await db.runTransaction(async (tx) => {
    const [categories, products] = await Promise.all([
      tx.get(root.collection("categories").orderBy(FieldPath.documentId()).limit(readCap)),
      tx.get(root.collection("products").orderBy(FieldPath.documentId()).limit(readCap)),
    ])
    if (categories.size >= readCap || products.size >= readCap) {
      throw new CasaCatalogImportError("La carta de Casa supera el límite de lectura.")
    }
    const parsedCategories = categories.docs
      .map((item) => ({ id: item.id, data: parseCasaCatalogCategory(item.data()) }))
      .filter((item) => item.data.active && item.data.isVisible)
    const ids = new Set(parsedCategories.map((item) => item.id))
    const parsedProducts = products.docs
      .map((item) => ({ id: item.id, data: parseCasaCatalogProduct(item.data()) }))
      .filter((item) => item.data.active && item.data.isVisible)
      .map((item) => ({ id: item.id, data: toSourceProduct(item.id, item.data, ids) }))
    const projected = projectPublicCatalog(
      parsedCategories.map((item) => toSourceCategory(item.id, item.data)),
      parsedProducts.map((item) => item.data),
    )
    assertPublicCatalogFits(projected)
    tx.set(root.collection("catalog").doc("public"), {
      fixture: true,
      purpose: "test",
      configured: true,
      categories: projected.categories,
      products: projected.products,
    })
  })
}

type CasaCatalogImportMode = "validate" | "preview" | "apply"

async function readCasaCatalogState(root: ReturnType<typeof casaRoot>) {
  const db = getDb()
  const [currentCategories, currentProducts] = await Promise.all([
    root.collection("categories").orderBy(FieldPath.documentId()).limit(readCap).get(),
    root.collection("products").orderBy(FieldPath.documentId()).limit(readCap).get(),
  ])
  if (currentCategories.size >= readCap || currentProducts.size >= readCap) {
    throw new CasaCatalogImportError("La carta de Casa supera el límite de lectura para la vista previa.")
  }
  const categories = new Map(
    currentCategories.docs.map((doc) => {
      try {
        return [doc.id, parseCasaCatalogCategory(doc.data())] as const
      } catch {
        throw new CasaCatalogImportError(`Categoría inválida: ${doc.id}`)
      }
    }),
  )
  const products = new Map(
    currentProducts.docs.map((doc) => {
      try {
        return [doc.id, parseCasaCatalogProduct(doc.data())] as const
      } catch {
        throw new CasaCatalogImportError(`Producto inválido: ${doc.id}`)
      }
    }),
  )
  return { categories, products, reads: { categories: currentCategories.size, products: currentProducts.size } }
}

async function importCasaCatalog(
  env: Record<string, string | undefined> = process.env,
  mode: CasaCatalogImportMode = "apply",
) {
  if (mode === "apply" && !casaCatalogImportAllowed(env)) {
    throw new CasaCatalogImportError(
      "La importación solo corre en emulador demo o en piu-pizza-cl con PIU_CASA_CATALOG_IMPORT_PRODUCTION=on.",
    )
  }

  const raw = JSON.parse(readFileSync(catalogFile, "utf8"))
  if (raw?.branchId !== branchId) throw new CasaCatalogImportError("El archivo no corresponde a Casa PIÙ.")

  let plan
  try {
    plan = planCasaCatalogImport(raw)
  } catch (error) {
    if (error instanceof CasaCatalogImportPlanError) throw new CasaCatalogImportError(error.message)
    throw error
  }

  if (mode === "validate") {
    return {
      mode,
      validation: plan.validation,
      categories: plan.categories.length,
      products: plan.products.length,
      published: false,
      retiredCategories: 0,
      retiredProducts: 0,
      restaurantUntouched: true,
    }
  }

  if (mode === "preview") {
    if (!firebaseDataAccessEnabled()) {
      throw new CasaCatalogImportError("La vista previa requiere PIU_FIREBASE_DATA=on o emulador.")
    }
    if (!casaCatalogPreviewAllowed(env)) {
      throw new CasaCatalogImportError(
        "Vista previa en piu-pizza-cl: exporta PIU_CASA_CATALOG_PREVIEW_PRODUCTION=on (solo lectura) o PIU_CASA_CATALOG_IMPORT_PRODUCTION=on.",
      )
    }
    const root = casaRoot()
    const state = await readCasaCatalogState(root)
    const diff = diffCasaCatalogImport(plan, state.categories, state.products)
    return {
      mode,
      branchId,
      validation: plan.validation,
      plan: {
        categories: plan.categories.length,
        products: plan.products.length,
      },
      diff,
      reads: state.reads,
      published: false,
      restaurantUntouched: true,
      scope: "branches/casa-piu/{categories,products,catalog/public}",
    }
  }

  const root = casaRoot()
  const db = getDb()
  const stamp = nowStamp()
  const categoryRefs = plan.categories.map((item) => root.collection("categories").doc(item.id))
  const productRefs = plan.products.map((item) => root.collection("products").doc(item.id))
  const [existingCategories, existingProducts, currentCategories, currentProducts] = await Promise.all([
    db.getAll(...categoryRefs),
    db.getAll(...productRefs),
    root.collection("categories").orderBy(FieldPath.documentId()).limit(readCap).get(),
    root.collection("products").orderBy(FieldPath.documentId()).limit(readCap).get(),
  ])
  const categoryState = new Map(existingCategories.map((item) => [item.id, item.data()]))
  const productState = new Map(existingProducts.map((item) => [item.id, item.data()]))

  const expectedCategoryIds = new Set(plan.categories.map((item) => item.id))
  const expectedProductIds = new Set(plan.products.map((item) => item.id))

  let batch = db.batch()
  let writes = 0
  const commit = async () => {
    if (writes === 0) return
    await batch.commit()
    batch = db.batch()
    writes = 0
  }
  const enqueue = async (ref: DocumentReference, data: DocumentData) => {
    batch.set(ref, data, { merge: false })
    writes += 1
    if (writes >= 400) await commit()
  }

  for (const category of plan.categories) {
    const current = categoryState.get(category.id)
    const createdAt = typeof current?.createdAt === "string" ? current.createdAt : stamp
    const merged = categoryDraftForImport(category, current ? parseCasaCatalogCategory(current) : undefined)
    await enqueue(root.collection("categories").doc(category.id), toCategoryDocument(merged, stamp, createdAt))
  }

  for (const product of plan.products) {
    const current = productState.get(product.id)
    const createdAt = typeof current?.createdAt === "string" ? current.createdAt : stamp
    const parsed = current ? parseCasaCatalogProduct(current) : undefined
    const merged = productDraftForImport(product, parsed)
    const existingUrl = parsed?.imageUrl ?? current?.imageUrl
    const imageUrl =
      typeof existingUrl === "string" && existingUrl && isCasaCatalogPhotoUrl(existingUrl) ? existingUrl : null
    await enqueue(root.collection("products").doc(product.id), toProductDocument(merged, stamp, imageUrl, createdAt))
  }

  let retiredCategories = 0
  for (const doc of currentCategories.docs) {
    if (expectedCategoryIds.has(doc.id)) continue
    const fields = parseCasaCatalogCategory(doc.data())
    if (!fields.active && !fields.isVisible) continue
    await enqueue(doc.ref, parseCasaCatalogCategory({ ...fields, active: false, isVisible: false, updatedAt: stamp }))
    retiredCategories += 1
  }

  let retiredProducts = 0
  for (const doc of currentProducts.docs) {
    if (expectedProductIds.has(doc.id)) continue
    const fields = parseCasaCatalogProduct(doc.data())
    if (!fields.active && !fields.isVisible) continue
    await enqueue(doc.ref, parseCasaCatalogProduct({ ...fields, active: false, isVisible: false, updatedAt: stamp }))
    retiredProducts += 1
  }

  await commit()
  await publishCasaCatalogSnapshot(root)

  return {
    mode,
    validation: plan.validation,
    categories: plan.categories.length,
    products: plan.products.length,
    published: true,
    retiredCategories,
    retiredProducts,
    restaurantUntouched: true,
    scope: "branches/casa-piu/{categories,products,catalog/public}",
  }
}

export { CasaCatalogImportError, importCasaCatalog }