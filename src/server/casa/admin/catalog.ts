import "server-only"

import { randomBytes } from "node:crypto"

import { CasaAccessError } from "@/lib/casa/access"
import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId } from "@/lib/casa/ids"
import { authorizeCasaWrite, requireCasaPermission } from "@/server/casa/authorization/service"
import { setCasaProductPrice } from "@/server/casa/authorization/price"
import {
  createCasaCategory,
  createCasaProduct,
  publishCasaCatalog,
  readCasaCatalogDraft,
  updateCasaCategory,
  updateCasaProduct,
} from "@/server/casa/catalog/service"
import { casaCatalogPhotosReady } from "@/server/casa/catalog/photos"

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
  return { ...draft, photos: casaCatalogPhotosReady() ? ("ready" as const) : ("pending" as const) }
}

async function runCasaCatalog(actor: unknown, body: Record<string, unknown>) {
  const action = typeof body.action === "string" ? body.action : ""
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
        description: text(body.description, 500),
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
  if (action === "product-update") {
    const availability = body.availability === "unavailable" ? "unavailable" : body.availability === "available" ? "available" : null
    if (!availability) throw new CasaDataError("invalid-document")
    return updateCasaProduct(
      text(body.id, 80),
      {
        categoryId: text(body.categoryId, 80),
        name: text(body.name, 80),
        description: text(body.description, 500),
        priceClp: whole(body.priceClp),
        availability,
        isFeatured: flag(body.isFeatured),
        isVisible: flag(body.isVisible),
        active: flag(body.active),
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
  throw new CasaAccessError("unknown-permission")
}

export { readCasaCatalogBoard, runCasaCatalog }
