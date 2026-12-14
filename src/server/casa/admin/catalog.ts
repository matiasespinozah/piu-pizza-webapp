import "server-only"

import { randomBytes, randomUUID } from "node:crypto"

import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId } from "@/lib/casa/ids"
import { authorizeCasaWrite, requireCasaPermission } from "@/server/casa/authorization/service"
import { setCasaProductPrice } from "@/server/casa/authorization/price"
import { catalogSlug, duplicateCategoryMessage, newCategoryId } from "@/lib/catalog/slug"
import {
  createCasaCategory,
  createCasaProduct,
  deleteCasaCategory,
  deleteCasaProduct,
  publishCasaCatalog,
  readCasaCatalogDraft,
  reorderCasaCategories,
  updateCasaCategory,
  updateCasaProduct,
} from "@/server/casa/catalog/service"
import { casaCatalogPhotosReady, deleteStoredCasaPhotos } from "@/server/casa/catalog/photos"

function slugFrom(name: string) {
  const slug = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  if (!slug) throw new CasaDataError("invalid-document")
  return slug
}

function documentId(prefix: string, name: string) {
  return requireDocumentId(`${prefix}-${slugFrom(name)}-${randomBytes(3).toString("hex")}`)
}

function text(value: unknown, max: number) {
  if (typeof value !== "string") throw new CasaDataError("invalid-document")
  const next = value.trim()
  if (next.length === 0 || next.length > max) throw new CasaDataError("invalid-document")
  return next
}

function optionalText(value: unknown, max: number) {
  if (value == null || value === "") return null
  return text(value, max)
}

/** Restaurant acepta descripción vacía; varios platos de Casa (aguas, bebidas) vienen así. */
function productDescription(value: unknown) {
  if (value == null) return ""
  if (typeof value !== "string") throw new CasaDataError("invalid-document", "Revisa los datos del producto.")
  const next = value.trim()
  if (next.length > 500) throw new CasaDataError("invalid-document", "La descripción admite hasta 500 caracteres.")
  return next
}

function productDocumentId(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null
  return requireDocumentId(value.trim())
}

function whole(value: unknown) {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new CasaDataError("invalid-document")
  return value
}

function flag(value: unknown) {
  if (typeof value !== "boolean") throw new CasaDataError("invalid-document")
  return value
}

function gateFor(actor: unknown, permission: string) {
  return async (tx: Parameters<typeof authorizeCasaWrite>[2]) => {
    await authorizeCasaWrite(actor, permission, tx)
  }
}

async function readCasaCatalogBoard(actor: unknown) {
  await requireCasaPermission(actor, "catalog.read")
  const draft = await readCasaCatalogDraft()
  return {
    photos: casaCatalogPhotosReady() ? ("ready" as const) : ("pending" as const),
    published: draft.published,
    categories: draft.categories.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      description: category.description,
      sortOrder: category.sortOrder,
      isVisible: category.isVisible,
    })),
    products: draft.products.map((product) => ({
      id: product.id,
      categoryId: product.categoryId,
      name: product.name,
      description: product.description,
      priceClp: product.priceClp,
      imageUrl: product.imageUrl,
      availability: product.availability,
      isFeatured: product.isFeatured,
      isVisible: product.isVisible,
      sortOrder: product.sortOrder,
    })),
  }
}

function asRecord(value: unknown) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

async function saveCategoryLikeRestaurant(actor: unknown, raw: unknown) {
  const input = asRecord(raw)
  if (!input) throw new CasaDataError("invalid-document", "Revisa los datos de la categoría.")
  const name = text(input.name, 80)
  const description = optionalText(input.description, 280)
  const sortOrder = whole(input.sortOrder)
  const isVisible = flag(input.isVisible)
  const existingId = typeof input.id === "string" && input.id.trim() ? text(input.id, 80) : null
  if (existingId) {
    await updateCasaCategory(
      existingId,
      { name, description, sortOrder, isVisible, active: true },
      gateFor(actor, "categories.manage"),
    )
    return { id: existingId }
  }
  const draft = await readCasaCatalogDraft()
  const existingIds = draft.categories.map((category) => category.id)
  const sameName = draft.categories.some(
    (category) => category.name.localeCompare(name, "es", { sensitivity: "accent" }) === 0,
  )
  if (sameName) throw new CasaDataError("conflict", duplicateCategoryMessage)
  const created = newCategoryId(name, existingIds)
  if (!created.ok) throw new CasaDataError("invalid-document", created.message)
  await createCasaCategory(
    created.id,
    { slug: catalogSlug(name) || created.id, name, description, sortOrder, active: true, isVisible },
    gateFor(actor, "categories.manage"),
  )
  return { id: created.id }
}

async function saveProductLikeRestaurant(actor: unknown, raw: unknown) {
  const input = asRecord(raw)
  if (!input) throw new CasaDataError("invalid-document", "Revisa los datos del producto.")
  const categoryId = text(input.categoryId, 80)
  const name = text(input.name, 80)
  const description = productDescription(input.description)
  const priceClp = whole(input.priceClp)
  const availability = input.availability === "unavailable" ? "unavailable" : input.availability === "available" ? "available" : null
  if (!availability) throw new CasaDataError("invalid-document", "Revisa los datos. Hay un campo vacío o un precio que no es un entero.")
  const isVisible = flag(input.isVisible)
  const isFeatured = flag(input.isFeatured)
  const sortOrder = whole(input.sortOrder)
  const existingId = productDocumentId(input.id)
  if (existingId) {
    await updateCasaProduct(
      existingId,
      { categoryId, name, description, priceClp, availability, isFeatured, isVisible, sortOrder, active: true },
      gateFor(actor, "products.update"),
    )
    return { id: existingId }
  }
  const id = requireDocumentId(randomUUID())
  await createCasaProduct(
    id,
    {
      categoryId,
      name,
      description,
      priceClp,
      active: true,
      availability,
      isFeatured,
      isVisible,
      sortOrder,
    },
    async (tx) => {
      await authorizeCasaWrite(actor, "products.create", tx)
      await authorizeCasaWrite(actor, "products.price", tx)
      await authorizeCasaWrite(actor, "products.availability", tx)
    },
  )
  return { id }
}

async function runCasaCatalog(actor: unknown, body: Record<string, unknown>) {
  const action = typeof body.action === "string" ? body.action : ""
  if (action === "save-category") return saveCategoryLikeRestaurant(actor, body.category)
  if (action === "reorder-categories") {
    const moves = Array.isArray(body.moves) ? body.moves : []
    const parsed = moves.map((item) => {
      const row = asRecord(item)
      if (!row) throw new CasaDataError("invalid-document")
      return { id: text(row.id, 80), sortOrder: whole(row.sortOrder) }
    })
    await reorderCasaCategories(parsed, gateFor(actor, "categories.manage"))
    return { ok: true }
  }
  if (action === "delete-category") {
    if (typeof body.id !== "string") throw new CasaDataError("invalid-document", "Falta la categoría.")
    return { id: await deleteCasaCategory(body.id, gateFor(actor, "categories.manage")) }
  }
  if (action === "save-product") return saveProductLikeRestaurant(actor, body.product)
  if (action === "delete-product") {
    if (typeof body.id !== "string") throw new CasaDataError("invalid-document", "Falta el producto.")
    const id = await deleteCasaProduct(body.id, gateFor(actor, "products.delete"))
    await deleteStoredCasaPhotos(id)
    return { id }
  }
  if (action === "category-create") {
    const name = text(body.name, 80)
    return createCasaCategory(
      documentId("cat", name),
      { slug: slugFrom(name), name, description: optionalText(body.description, 280), sortOrder: whole(body.sortOrder), active: true, isVisible: true },
      gateFor(actor, "categories.manage"),
    )
  }
  if (action === "category-update") {
    return updateCasaCategory(
      text(body.id, 80),
      {
        name: text(body.name, 80),
        description: optionalText(body.description, 280),
        sortOrder: whole(body.sortOrder),
        active: flag(body.active),
        isVisible: flag(body.isVisible),
      },
      gateFor(actor, "categories.manage"),
    )
  }
  if (action === "product-create") {
    const name = text(body.name, 80)
    const availability = body.availability === "unavailable" ? "unavailable" : body.availability === "available" ? "available" : null
    if (!availability) throw new CasaDataError("invalid-document")
    return createCasaProduct(
      documentId("pro", name),
      {
        categoryId: text(body.categoryId, 80),
        name,
        description: productDescription(body.description),
        priceClp: whole(body.priceClp),
        active: true,
        availability,
        isFeatured: flag(body.isFeatured),
        isVisible: flag(body.isVisible),
        sortOrder: whole(body.sortOrder),
      },
      async (tx) => {
        await authorizeCasaWrite(actor, "products.create", tx)
        await authorizeCasaWrite(actor, "products.price", tx)
        await authorizeCasaWrite(actor, "products.availability", tx)
      },
    )
  }
  if (action === "product-set-visibility") {
    return updateCasaProduct(text(body.id, 80), { isVisible: flag(body.isVisible) }, gateFor(actor, "products.update"))
  }
  if (action === "product-set-availability") {
    const availability = body.availability === "unavailable" ? "unavailable" : body.availability === "available" ? "available" : null
    if (!availability) throw new CasaDataError("invalid-document")
    return updateCasaProduct(
      text(body.id, 80),
      { availability },
      async (tx) => {
        await authorizeCasaWrite(actor, "products.update", tx)
        await authorizeCasaWrite(actor, "products.availability", tx)
      },
    )
  }
  if (action === "product-update") {
    const availability = body.availability === "unavailable" ? "unavailable" : body.availability === "available" ? "available" : null
    if (!availability) throw new CasaDataError("invalid-document")
    return updateCasaProduct(
      text(body.id, 80),
      {
        categoryId: text(body.categoryId, 80),
        name: text(body.name, 80),
        description: productDescription(body.description),
        priceClp: whole(body.priceClp),
        availability,
        isFeatured: flag(body.isFeatured),
        isVisible: flag(body.isVisible),
        active: body.active === undefined ? true : flag(body.active),
        sortOrder: whole(body.sortOrder),
      },
      async (tx) => {
        await authorizeCasaWrite(actor, "products.update", tx)
        await authorizeCasaWrite(actor, "products.price", tx)
        await authorizeCasaWrite(actor, "products.availability", tx)
      },
    )
  }
  if (action === "product-price") return setCasaProductPrice(actor, text(body.id, 80), whole(body.priceClp))
  if (action === "publish") return publishCasaCatalog(gateFor(actor, "catalog.publish"))
  throw new CasaDataError("invalid-document", "Esa acción no es válida.")
}

export { readCasaCatalogBoard, runCasaCatalog }
