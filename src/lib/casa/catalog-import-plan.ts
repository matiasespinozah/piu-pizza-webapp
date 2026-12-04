import { z } from "zod"

import { requireDocumentId } from "@/lib/casa/ids"

const productionProjectId = "piu-pizza-cl"
const expectedCategories = 9
const expectedProducts = 73

const sourceProductSchema = z.object({
  id: z.string().trim().min(1).max(128),
  categoryId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  price: z.number().int().nonnegative(),
  description: z.string().max(500).nullable(),
  variantHints: z.array(z.string().trim().min(1).max(80)),
  sortOrder: z.number().int(),
  available: z.boolean(),
  publish: z.boolean(),
})

const sourceCategorySchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  sortOrder: z.number().int(),
  publish: z.boolean(),
  products: z.array(sourceProductSchema),
})

const sourceCatalogSchema = z.object({
  branchId: z.literal("casa-piu"),
  categories: z.array(sourceCategorySchema),
})

type CasaCatalogCategoryDraft = {
  id: string
  slug: string
  name: string
  description: null
  sortOrder: number
  active: boolean
  isVisible: boolean
}

type CasaCatalogProductDraft = {
  id: string
  categoryId: string
  name: string
  description: string
  priceClp: number
  availability: "available" | "unavailable"
  isFeatured: boolean
  active: boolean
  isVisible: boolean
  sortOrder: number
  variantHints: string[]
}

type CasaCatalogImportPlan = {
  categories: CasaCatalogCategoryDraft[]
  products: CasaCatalogProductDraft[]
  validation: {
    categories: number
    products: number
    excludedCategories: number
    excludedProducts: number
    unavailableProducts: number
    productsWithVariantHints: number
    variantHintSamples: { id: string; name: string; hints: string[] }[]
  }
}

class CasaCatalogImportPlanError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "CasaCatalogImportPlanError"
  }
}

function casaCatalogImportAllowed(env: Record<string, string | undefined> = process.env) {
  const project = env.GOOGLE_CLOUD_PROJECT || env.GCLOUD_PROJECT || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ""
  if (!project) return false
  if (env.FIRESTORE_EMULATOR_HOST) return project.startsWith("demo-") && project !== productionProjectId
  if (project === productionProjectId) return env.PIU_CASA_CATALOG_IMPORT_PRODUCTION === "on"
  return env.PIU_APP_ENV === "staging" && env.PIU_EXPECTED_FIREBASE_PROJECT === project
}

/** Vista previa contra Firestore real: solo lectura, sin escribir. */
function casaCatalogPreviewAllowed(env: Record<string, string | undefined> = process.env) {
  if (casaCatalogImportAllowed(env)) return true
  const project = env.GOOGLE_CLOUD_PROJECT || env.GCLOUD_PROJECT || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ""
  if (!project || env.FIRESTORE_EMULATOR_HOST) return false
  if (project === productionProjectId) return env.PIU_CASA_CATALOG_PREVIEW_PRODUCTION === "on"
  return false
}

function appendVariantReference(description: string | null, hints: string[]): string {
  const base = (description ?? "").trim()
  if (hints.length === 0) return base
  const note = `Referencias del menú (sin precio adicional confirmado): ${hints.join(", ")}.`
  if (!base) return note.slice(0, 500)
  const combined = `${base}\n\n${note}`
  return combined.length <= 500 ? combined : base.slice(0, 500)
}

function planCasaCatalogImport(input: unknown): CasaCatalogImportPlan {
  const parsed = sourceCatalogSchema.safeParse(input)
  if (!parsed.success) throw new CasaCatalogImportPlanError("El archivo no cumple el esquema de Casa PIÙ.")

  const categories: CasaCatalogCategoryDraft[] = []
  const products: CasaCatalogProductDraft[] = []
  const categoryIds = new Set<string>()
  const productIds = new Set<string>()
  let excludedCategories = 0
  let excludedProducts = 0
  let unavailableProducts = 0
  const variantHintSamples: CasaCatalogImportPlan["validation"]["variantHintSamples"] = []

  for (const category of parsed.data.categories) {
    requireDocumentId(category.id)
    if (!category.publish) {
      excludedCategories += 1
      for (const product of category.products) {
        if (!product.publish) excludedProducts += 1
      }
      continue
    }
    if (categoryIds.has(category.id)) throw new CasaCatalogImportPlanError(`Categoría duplicada: ${category.id}`)
    categoryIds.add(category.id)
    categories.push({
      id: category.id,
      slug: category.id,
      name: category.name,
      description: null,
      sortOrder: category.sortOrder,
      active: true,
      isVisible: true,
    })

    for (const product of category.products) {
      requireDocumentId(product.id)
      if (product.categoryId !== category.id) {
        throw new CasaCatalogImportPlanError(`El producto ${product.id} no coincide con su categoría.`)
      }
      if (!product.publish) {
        excludedProducts += 1
        continue
      }
      if (productIds.has(product.id)) throw new CasaCatalogImportPlanError(`Producto duplicado: ${product.id}`)
      productIds.add(product.id)
      if (!product.available) unavailableProducts += 1
      if (product.variantHints.length > 0 && variantHintSamples.length < 8) {
        variantHintSamples.push({ id: product.id, name: product.name, hints: product.variantHints })
      }
      products.push({
        id: product.id,
        categoryId: product.categoryId,
        name: product.name,
        description: appendVariantReference(product.description, product.variantHints),
        priceClp: product.price,
        availability: product.available ? "available" : "unavailable",
        isFeatured: false,
        active: true,
        isVisible: true,
        sortOrder: product.sortOrder,
        variantHints: product.variantHints,
      })
    }
  }

  if (categories.length !== expectedCategories) {
    throw new CasaCatalogImportPlanError(
      `Se esperaban ${expectedCategories} categorías publicables y hay ${categories.length}.`,
    )
  }
  if (products.length !== expectedProducts) {
    throw new CasaCatalogImportPlanError(`Se esperaban ${expectedProducts} productos publicables y hay ${products.length}.`)
  }

  const productsWithVariantHints = products.filter((item) => item.variantHints.length > 0).length

  return {
    categories,
    products,
    validation: {
      categories: categories.length,
      products: products.length,
      excludedCategories,
      excludedProducts,
      unavailableProducts,
      productsWithVariantHints,
      variantHintSamples,
    },
  }
}

export {
  CasaCatalogImportPlanError,
  casaCatalogImportAllowed,
  casaCatalogPreviewAllowed,
  expectedCategories,
  expectedProducts,
  planCasaCatalogImport,
}
export type { CasaCatalogCategoryDraft, CasaCatalogImportPlan, CasaCatalogProductDraft }