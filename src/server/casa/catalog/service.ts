import "server-only"

import { FieldPath, type Transaction } from "firebase-admin/firestore"

import {
  projectPublicCatalog,
  assertPublicCatalogFits,
  PublicCatalogTooLargeError,
  type SourceCategory,
  type SourceProduct,
} from "@/lib/catalog/public-snapshot"
import {
  parseCasaCatalogCategory,
  parseCasaCatalogProduct,
  type CasaCatalogCategory,
  type CasaCatalogProduct,
} from "@/lib/casa/catalog"
import { isCasaCatalogPhotoUrl } from "@/lib/casa/catalog/photos"
import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId } from "@/lib/casa/ids"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

const readCap = 200

type CasaWriteGate = (tx: Transaction) => Promise<void>

type CasaCatalogSources = {
  categories: { id: string; data: CasaCatalogCategory }[]
  products: { id: string; data: CasaCatalogProduct }[]
}

function nowStamp() {
  return new Date().toISOString()
}

function casaRoot() {
  assertCasaDataTarget()
  return getDb().collection("branches").doc("casa-piu")
}

async function readCasaCatalogSourcesTx(tx: Transaction): Promise<CasaCatalogSources> {
  const root = casaRoot()
  const [categories, products] = await Promise.all([
    tx.get(root.collection("categories").orderBy(FieldPath.documentId()).limit(readCap)),
    tx.get(root.collection("products").orderBy(FieldPath.documentId()).limit(readCap)),
  ])
  if (categories.size >= readCap || products.size >= readCap) throw new CasaDataError("invalid-document")
  return {
    categories: categories.docs.flatMap((item) => {
      try {
        return [{ id: item.id, data: parseCasaCatalogCategory(item.data()) }]
      } catch {
        return []
      }
    }),
    products: products.docs.flatMap((item) => {
      try {
        return [{ id: item.id, data: parseCasaCatalogProduct(item.data()) }]
      } catch {
        return []
      }
    }),
  }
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
    imageUrl: data.imageUrl && isCasaCatalogPhotoUrl(data.imageUrl) ? data.imageUrl : null,
    availability: data.availability,
    isFeatured: data.isFeatured,
    isVisible: data.active && data.isVisible,
    sortOrder: data.sortOrder,
  }
}

function writeCasaPublicCatalogFromSources(tx: Transaction, sources: CasaCatalogSources) {
  const ids = new Set(sources.categories.map((item) => item.id))
  const products = sources.products.flatMap((item) => {
    if (!ids.has(item.data.categoryId)) return []
    try {
      return [toSourceProduct(item.id, item.data, ids)]
    } catch {
      return []
    }
  })
  let projected
  try {
    projected = projectPublicCatalog(
      sources.categories.map((item) => toSourceCategory(item.id, item.data)),
      products,
    )
    assertPublicCatalogFits(projected)
  } catch (error) {
    if (error instanceof PublicCatalogTooLargeError) {
      throw new CasaDataError("invalid-document", "La carta supera lo que se puede publicar de una vez.")
    }
    throw error
  }
  tx.set(casaRoot().collection("catalog").doc("public"), {
    fixture: true,
    purpose: "test",
    configured: true,
    categories: projected.categories,
    products: projected.products,
  })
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
    const sources = await readCasaCatalogSourcesTx(tx)
    if (sources.categories.some((item) => item.id === documentId)) throw new CasaDataError("invalid-document")
    tx.create(casaDocumentRef("categories", documentId), parsed)
    sources.categories.push({ id: documentId, data: parsed })
    writeCasaPublicCatalogFromSources(tx, sources)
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
    const sources = await readCasaCatalogSourcesTx(tx)
    const current = sources.categories.find((item) => item.id === documentId)
    if (!current) throw new CasaDataError("invalid-document")
    const next = parseCasaCatalogCategory({ ...current.data, ...patch, imageUrl: null, updatedAt: nowStamp() })
    tx.set(casaDocumentRef("categories", documentId), next)
    current.data = next
    writeCasaPublicCatalogFromSources(tx, sources)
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
    const sources = await readCasaCatalogSourcesTx(tx)
    if (!sources.categories.some((item) => item.id === categoryId)) {
      throw new CasaDataError("invalid-document", "Esa categoría no existe.")
    }
    if (sources.products.some((item) => item.id === documentId)) throw new CasaDataError("invalid-document")
    tx.create(casaDocumentRef("products", documentId), parsed)
    sources.products.push({ id: documentId, data: parsed })
    writeCasaPublicCatalogFromSources(tx, sources)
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
    const sources = await readCasaCatalogSourcesTx(tx)
    const current = sources.products.find((item) => item.id === documentId)
    if (!current) throw new CasaDataError("invalid-document", "Ese producto no está en la carta.")
    if (categoryId && !sources.categories.some((item) => item.id === categoryId)) {
      throw new CasaDataError("invalid-document", "Esa categoría no existe.")
    }
    const next = parseCasaCatalogProduct({ ...current.data, ...patch, updatedAt: nowStamp() })
    tx.set(casaDocumentRef("products", documentId), next)
    current.data = next
    writeCasaPublicCatalogFromSources(tx, sources)
  })
  return documentId
}

async function reorderCasaCategories(moves: readonly { id: string; sortOrder: number }[], gate?: CasaWriteGate) {
  const parsedMoves = moves.map((move) => ({ id: requireDocumentId(move.id), sortOrder: move.sortOrder }))
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const sources = await readCasaCatalogSourcesTx(tx)
    for (const move of parsedMoves) {
      const current = sources.categories.find((item) => item.id === move.id)
      if (!current) throw new CasaDataError("invalid-document", "Esa categoría no está en la carta.")
      current.data = parseCasaCatalogCategory({ ...current.data, sortOrder: move.sortOrder, updatedAt: nowStamp() })
      tx.set(casaDocumentRef("categories", move.id), current.data)
    }
    writeCasaPublicCatalogFromSources(tx, sources)
  })
}

async function deleteCasaCategory(id: string, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const sources = await readCasaCatalogSourcesTx(tx)
    if (!sources.categories.some((item) => item.id === documentId)) {
      throw new CasaDataError("invalid-document", "Esa categoría no está en la carta.")
    }
    if (sources.products.some((item) => item.data.categoryId === documentId)) {
      throw new CasaDataError("conflict", "Esa categoría todavía tiene productos. Muévelos o elimínalos antes.")
    }
    tx.delete(casaDocumentRef("categories", documentId))
    sources.categories = sources.categories.filter((item) => item.id !== documentId)
    writeCasaPublicCatalogFromSources(tx, sources)
  })
  return documentId
}

async function deleteCasaProduct(id: string, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const sources = await readCasaCatalogSourcesTx(tx)
    if (!sources.products.some((item) => item.id === documentId)) {
      throw new CasaDataError("invalid-document", "Ese producto no está en la carta.")
    }
    tx.delete(casaDocumentRef("products", documentId))
    sources.products = sources.products.filter((item) => item.id !== documentId)
    writeCasaPublicCatalogFromSources(tx, sources)
  })
  return documentId
}

/** Arma la proyección y la guarda solo en el árbol de Casa. Si falla, no escribe. */
async function publishCasaCatalog(gate?: CasaWriteGate) {
  let path = ""
  await getDb().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const sources = await readCasaCatalogSourcesTx(tx)
    writeCasaPublicCatalogFromSources(tx, sources)
    path = casaRoot().collection("catalog").doc("public").path
  })
  if (!path.startsWith("branches/casa-piu/catalog/public")) throw new CasaDataError("escape")
  return path
}

async function readCasaCatalogDraft() {
  const root = casaRoot()
  const [categories, products, published] = await Promise.all([
    root.collection("categories").orderBy(FieldPath.documentId()).limit(readCap).get(),
    root.collection("products").orderBy(FieldPath.documentId()).limit(readCap).get(),
    root.collection("catalog").doc("public").get(),
  ])
  if (categories.size >= readCap || products.size >= readCap) throw new CasaDataError("invalid-document")
  return {
    categories: categories.docs.flatMap((item) => {
      try {
        const data = parseCasaCatalogCategory(item.data())
        return [
          {
            id: item.id,
            slug: data.slug,
            name: data.name,
            description: data.description,
            sortOrder: data.sortOrder,
            active: data.active,
            isVisible: data.isVisible,
          },
        ]
      } catch {
        return []
      }
    }),
    products: products.docs.flatMap((item) => {
      try {
        const data = parseCasaCatalogProduct(item.data())
        return [
          {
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
          },
        ]
      } catch {
        return []
      }
    }),
    published: published.exists,
  }
}

export {
  createCasaCategory,
  createCasaProduct,
  deleteCasaCategory,
  deleteCasaProduct,
  publishCasaCatalog,
  readCasaCatalogDraft,
  readCasaCatalogSourcesTx,
  reorderCasaCategories,
  updateCasaCategory,
  updateCasaProduct,
  writeCasaPublicCatalogFromSources,
}
export type { CasaCatalogSources }