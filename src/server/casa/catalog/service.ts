import "server-only"

import { FieldPath, type Transaction } from "firebase-admin/firestore"

import { projectPublicCatalog, assertPublicCatalogFits, type SourceCategory, type SourceProduct } from "@/lib/catalog/public-snapshot"
import {
  parseCasaCatalogCategory,
  parseCasaCatalogProduct,
  type CasaCatalogCategory,
  type CasaCatalogProduct,
} from "@/lib/casa/catalog"
import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId } from "@/lib/casa/ids"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

const readCap = 200

type CasaWriteGate = (tx: Transaction) => Promise<void>

function nowStamp() {
  return new Date().toISOString()
}

function casaRoot() {
  assertCasaDataTarget()
  return getDb().collection("branches").doc("casa-piu")
}

async function createCasaCategory(
  id: string,
  input: Omit<CasaCatalogCategory, "fixture" | "purpose" | "createdAt" | "updatedAt" | "imageUrl">,
  gate?: CasaWriteGate,
) {
  const documentId = requireDocumentId(id)
  const stamp = nowStamp()
  const parsed = parseCasaCatalogCategory({ ...input, imageUrl: null, fixture: true, purpose: "test", createdAt: stamp, updatedAt: stamp })
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    tx.create(casaDocumentRef("categories", documentId), parsed)
  })
  return documentId
}

async function updateCasaCategory(
  id: string,
  patch: Partial<Pick<CasaCatalogCategory, "name" | "description" | "sortOrder" | "active" | "isVisible">>,
  gate?: CasaWriteGate,
) {
  const documentId = requireDocumentId(id)
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const snap = await tx.get(casaDocumentRef("categories", documentId))
    if (!snap.exists) throw new CasaDataError("invalid-document")
    const current = parseCasaCatalogCategory(snap.data())
    const next = parseCasaCatalogCategory({ ...current, ...patch, imageUrl: null, updatedAt: nowStamp() })
    tx.set(casaDocumentRef("categories", documentId), next)
  })
  return documentId
}

async function createCasaProduct(
  id: string,
  input: Omit<CasaCatalogProduct, "fixture" | "purpose" | "createdAt" | "updatedAt" | "imageUrl">,
  gate?: CasaWriteGate,
) {
  const documentId = requireDocumentId(id)
  const categoryId = requireDocumentId(input.categoryId)
  const stamp = nowStamp()
  const parsed = parseCasaCatalogProduct({ ...input, categoryId, imageUrl: null, fixture: true, purpose: "test", createdAt: stamp, updatedAt: stamp })
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const category = await tx.get(casaDocumentRef("categories", categoryId))
    if (!category.exists) throw new CasaDataError("invalid-document")
    tx.create(casaDocumentRef("products", documentId), parsed)
  })
  return documentId
}

async function updateCasaProduct(
  id: string,
  patch: Partial<Pick<CasaCatalogProduct, "name" | "description" | "priceClp" | "availability" | "isFeatured" | "isVisible" | "active" | "sortOrder" | "categoryId">>,
  gate?: CasaWriteGate,
) {
  const documentId = requireDocumentId(id)
  const categoryId = patch.categoryId ? requireDocumentId(patch.categoryId) : null
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const snap = await tx.get(casaDocumentRef("products", documentId))
    if (!snap.exists) throw new CasaDataError("invalid-document")
    const fields = parseCasaCatalogProduct(snap.data())
    if (categoryId) {
      const category = await tx.get(casaDocumentRef("categories", categoryId))
      if (!category.exists) throw new CasaDataError("invalid-document")
    }
    const next = parseCasaCatalogProduct({ ...fields, ...patch, updatedAt: nowStamp() })
    tx.set(casaDocumentRef("products", documentId), next)
  })
  return documentId
}

function toSourceCategory(id: string, data: CasaCatalogCategory): SourceCategory {
  return { id, slug: data.slug, name: data.name, description: data.description, sortOrder: data.sortOrder, isVisible: data.active && data.isVisible }
}

function toSourceProduct(id: string, data: CasaCatalogProduct, categories: ReadonlySet<string>): SourceProduct {
  if (!categories.has(data.categoryId)) throw new CasaDataError("invalid-document")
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

/** Arma la proyección y la guarda solo en el árbol de Casa. Si falla, no escribe. */
async function publishCasaCatalog(gate?: CasaWriteGate) {
  const root = casaRoot()
  let path = ""
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const [categories, products] = await Promise.all([
      tx.get(root.collection("categories").orderBy(FieldPath.documentId()).limit(readCap)),
      tx.get(root.collection("products").orderBy(FieldPath.documentId()).limit(readCap)),
    ])
    if (categories.size >= readCap || products.size >= readCap) throw new CasaDataError("invalid-document")
    const parsedCategories = categories.docs.map((item) => ({ id: item.id, data: parseCasaCatalogCategory(item.data()) }))
    const ids = new Set(parsedCategories.map((item) => item.id))
    const parsedProducts = products.docs.map((item) => ({ id: item.id, data: toSourceProduct(item.id, parseCasaCatalogProduct(item.data()), ids) }))
    const projected = projectPublicCatalog(
      parsedCategories.map((item) => toSourceCategory(item.id, item.data)),
      parsedProducts.map((item) => item.data),
    )
    assertPublicCatalogFits(projected)
    const ref = root.collection("catalog").doc("public")
    tx.set(ref, { fixture: true, purpose: "test", configured: true, categories: projected.categories, products: projected.products })
    path = ref.path
  })
  if (!path.startsWith("branches/casa-piu/catalog/public")) throw new CasaDataError("escape")
  return path
}

async function readCasaCatalogDraft() {
  const root = casaRoot()
  const [categories, products, published] = await Promise.all([
    root.collection("categories").orderBy(FieldPath.documentId()).limit(80).get(),
    root.collection("products").orderBy(FieldPath.documentId()).limit(80).get(),
    root.collection("catalog").doc("public").get(),
  ])
  return {
    categories: categories.docs.map((item) => {
      const data = parseCasaCatalogCategory(item.data())
      return {
        id: item.id,
        name: data.name,
        description: data.description ?? "",
        sortOrder: data.sortOrder,
        active: data.active,
        isVisible: data.isVisible,
      }
    }),
    products: products.docs.map((item) => {
      const data = parseCasaCatalogProduct(item.data())
      return {
        id: item.id,
        categoryId: data.categoryId,
        name: data.name,
        description: data.description,
        priceClp: data.priceClp,
        availability: data.availability,
        isFeatured: data.isFeatured,
        isVisible: data.isVisible,
        active: data.active,
        sortOrder: data.sortOrder,
        imageUrl: data.imageUrl ?? null,
      }
    }),
    published: published.exists,
  }
}

export { createCasaCategory, createCasaProduct, publishCasaCatalog, readCasaCatalogDraft, updateCasaCategory, updateCasaProduct }
