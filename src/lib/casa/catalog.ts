import { z } from "zod"

import type { Category, Product } from "@/lib/catalog/types"

import { isCasaCatalogPhotoUrl } from "@/lib/casa/catalog/photos"
import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId } from "@/lib/casa/ids"

const casaImageUrl = z
  .union([z.null(), z.string().trim().max(2048)])
  .superRefine((value, ctx) => {
    if (value !== null && !isCasaCatalogPhotoUrl(value)) {
      ctx.addIssue({ code: "custom", message: "invalid-photo" })
    }
  })

const stamp = z.string().datetime()
const fixture = { fixture: z.literal(true), purpose: z.literal("test") }

const casaCatalogCategorySchema = z
  .object({
    ...fixture,
    slug: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(280).nullable(),
    sortOrder: z.number().int(),
    imageUrl: casaImageUrl,
    active: z.boolean(),
    isVisible: z.boolean(),
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()

const casaCatalogProductSchema = z
  .object({
    ...fixture,
    categoryId: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500),
    priceClp: z.number().int().nonnegative(),
    imageUrl: casaImageUrl,
    active: z.boolean(),
    availability: z.enum(["available", "unavailable"]),
    isFeatured: z.boolean(),
    isVisible: z.boolean(),
    sortOrder: z.number().int(),
    createdAt: stamp,
    updatedAt: stamp,
  })
  .strict()

type CasaCatalogCategory = z.infer<typeof casaCatalogCategorySchema>
type CasaCatalogProduct = z.infer<typeof casaCatalogProductSchema>

function stampOf(value: unknown) {
  if (typeof value === "string") return value
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  return value
}

function parseCasaCatalogCategory(data: unknown) {
  const parsed = casaCatalogCategorySchema.safeParse(normalizeCasaCatalogRecord(data, "category"))
  if (!parsed.success) throw new CasaDataError("invalid-document")
  return parsed.data
}

function normalizeCasaCatalogRecord(data: unknown, kind: "product" | "category" = "product") {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return data
  const raw = data as Record<string, unknown>
  const imageUrl = raw.imageUrl === "" || (typeof raw.imageUrl === "string" && !isCasaCatalogPhotoUrl(raw.imageUrl)) ? null : raw.imageUrl
  if (kind === "category") {
    return {
      fixture: true,
      purpose: "test",
      slug: raw.slug,
      name: raw.name,
      description: raw.description === undefined ? null : raw.description,
      sortOrder: raw.sortOrder,
      imageUrl,
      active: raw.active,
      isVisible: raw.isVisible,
      createdAt: stampOf(raw.createdAt),
      updatedAt: stampOf(raw.updatedAt),
    }
  }
  return {
    fixture: true,
    purpose: "test",
    categoryId: raw.categoryId,
    name: raw.name,
    description: typeof raw.description === "string" ? raw.description : "",
    priceClp: raw.priceClp,
    imageUrl,
    active: raw.active,
    availability: raw.availability,
    isFeatured: raw.isFeatured,
    isVisible: raw.isVisible,
    sortOrder: raw.sortOrder,
    createdAt: stampOf(raw.createdAt),
    updatedAt: stampOf(raw.updatedAt),
  }
}

function parseCasaCatalogProduct(data: unknown) {
  const parsed = casaCatalogProductSchema.safeParse(normalizeCasaCatalogRecord(data, "product"))
  if (!parsed.success) throw new CasaDataError("invalid-document")
  requireDocumentId(parsed.data.categoryId)
  return parsed.data
}

const publishedCategorySchema = z.object({
  id: z.string().trim().min(1).max(80),
  slug: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(280).nullable(),
  sortOrder: z.number().int(),
})

const publishedProductSchema = z.object({
  id: z.string().trim().min(1).max(80),
  categoryId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500),
  priceClp: z.number().int().nonnegative(),
  imageUrl: z.union([z.null(), z.string().trim().max(2048)]),
  availability: z.enum(["available", "unavailable"]),
  isFeatured: z.boolean(),
  sortOrder: z.number().int(),
})

const casaPublishedCatalogSchema = z.object({
  fixture: z.literal(true).optional(),
  purpose: z.literal("test").optional(),
  configured: z.literal(true).optional(),
  categories: z.array(publishedCategorySchema),
  products: z.array(publishedProductSchema),
})

function readPublishedCasaCatalog(data: unknown): { categories: Category[]; products: Product[] } | null {
  const parsed = casaPublishedCatalogSchema.safeParse(data)
  if (!parsed.success) return null
  const ids = new Set(parsed.data.categories.map((item) => item.id))
  if (parsed.data.products.some((item) => !ids.has(item.categoryId))) return null
  return {
    categories: parsed.data.categories.map((item) => ({ ...item, description: item.description ?? undefined, isVisible: true })),
    products: parsed.data.products.map((item) => ({
      ...item,
      imageUrl: item.imageUrl && isCasaCatalogPhotoUrl(item.imageUrl) ? item.imageUrl : null,
    })),
  }
}

export {
  casaCatalogCategorySchema,
  casaCatalogProductSchema,
  casaPublishedCatalogSchema,
  parseCasaCatalogCategory,
  parseCasaCatalogProduct,
  readPublishedCasaCatalog,
}
export type { CasaCatalogCategory, CasaCatalogProduct }
