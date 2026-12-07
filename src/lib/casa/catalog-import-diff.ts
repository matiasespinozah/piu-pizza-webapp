import type { CasaCatalogCategory, CasaCatalogProduct } from "@/lib/casa/catalog"
import type { CasaCatalogImportPlan } from "@/lib/casa/catalog-import-plan"
import { categoryDraftForImport, productDraftForImport } from "@/lib/casa/catalog-import-merge"
import { isCasaCatalogPhotoUrl } from "@/lib/casa/catalog/photos"

type CasaCatalogIdRow = { id: string; name: string }

type CasaCatalogProductUpdateRow = CasaCatalogIdRow & {
  changes: string[]
  keepsPhoto: boolean
}

type CasaCatalogImportDiff = {
  categories: {
    create: CasaCatalogIdRow[]
    update: { id: string; name: string; changes: string[] }[]
    deactivate: CasaCatalogIdRow[]
  }
  products: {
    create: CasaCatalogIdRow[]
    update: CasaCatalogProductUpdateRow[]
    deactivate: CasaCatalogIdRow[]
    photosPreserved: number
    photosCleared: number
  }
  totals: {
    categoriesCreate: number
    categoriesUpdate: number
    categoriesDeactivate: number
    productsCreate: number
    productsUpdate: number
    productsDeactivate: number
  }
}

function categorySnapshot(draft: CasaCatalogImportPlan["categories"][number]) {
  return {
    slug: draft.slug,
    name: draft.name,
    description: draft.description,
    sortOrder: draft.sortOrder,
    active: draft.active,
    isVisible: draft.isVisible,
  }
}

function categorySnapshotFromDoc(doc: CasaCatalogCategory) {
  return {
    slug: doc.slug,
    name: doc.name,
    description: doc.description,
    sortOrder: doc.sortOrder,
    active: doc.active,
    isVisible: doc.isVisible,
  }
}

function productSnapshotFromDraft(
  draft: CasaCatalogImportPlan["products"][number],
  imageUrl: string | null,
) {
  return {
    categoryId: draft.categoryId,
    name: draft.name,
    description: draft.description,
    priceClp: draft.priceClp,
    availability: draft.availability,
    isFeatured: draft.isFeatured,
    isVisible: draft.isVisible,
    active: draft.active,
    sortOrder: draft.sortOrder,
    imageUrl,
  }
}

function productSnapshotFromDoc(doc: CasaCatalogProduct, imageUrl: string | null) {
  return {
    categoryId: doc.categoryId,
    name: doc.name,
    description: doc.description,
    priceClp: doc.priceClp,
    availability: doc.availability,
    isFeatured: doc.isFeatured,
    isVisible: doc.isVisible,
    active: doc.active,
    sortOrder: doc.sortOrder,
    imageUrl,
  }
}

function diffRecord<T extends Record<string, unknown>>(next: T, current: T, labels: Record<keyof T, string>) {
  const changes: string[] = []
  for (const key of Object.keys(labels) as (keyof T)[]) {
    if (next[key] !== current[key]) changes.push(labels[key])
  }
  return changes
}

const categoryLabels = {
  slug: "slug",
  name: "nombre",
  description: "descripción",
  sortOrder: "orden",
  active: "activa",
  isVisible: "visible",
} as const

const productLabels = {
  categoryId: "categoría",
  name: "nombre",
  description: "descripción",
  priceClp: "precio",
  availability: "disponibilidad",
  isFeatured: "destacado",
  isVisible: "visible",
  active: "activo",
  sortOrder: "orden",
  imageUrl: "foto",
} as const

function preservedPhotoUrl(current: CasaCatalogProduct | undefined) {
  const existingUrl = current?.imageUrl ?? null
  if (typeof existingUrl === "string" && existingUrl && isCasaCatalogPhotoUrl(existingUrl)) return existingUrl
  return null
}

function diffCasaCatalogImport(
  plan: CasaCatalogImportPlan,
  existingCategories: ReadonlyMap<string, CasaCatalogCategory>,
  existingProducts: ReadonlyMap<string, CasaCatalogProduct>,
): CasaCatalogImportDiff {
  const createCategories: CasaCatalogIdRow[] = []
  const updateCategories: CasaCatalogImportDiff["categories"]["update"] = []
  const expectedCategoryIds = new Set<string>()

  for (const category of plan.categories) {
    expectedCategoryIds.add(category.id)
    const current = existingCategories.get(category.id)
    const next = categorySnapshot(categoryDraftForImport(category, current))
    if (!current) {
      createCategories.push({ id: category.id, name: category.name })
      continue
    }
    const changes = diffRecord(next, categorySnapshotFromDoc(current), categoryLabels)
    if (changes.length > 0) updateCategories.push({ id: category.id, name: category.name, changes })
  }

  const deactivateCategories: CasaCatalogIdRow[] = []
  for (const [id, current] of existingCategories) {
    if (expectedCategoryIds.has(id)) continue
    if (!current.active && !current.isVisible) continue
    deactivateCategories.push({ id, name: current.name })
  }

  const createProducts: CasaCatalogIdRow[] = []
  const updateProducts: CasaCatalogProductUpdateRow[] = []
  const expectedProductIds = new Set<string>()
  let photosPreserved = 0
  let photosCleared = 0

  for (const product of plan.products) {
    expectedProductIds.add(product.id)
    const current = existingProducts.get(product.id)
    const preserved = preservedPhotoUrl(current)
    if (preserved) photosPreserved += 1
    else if (current?.imageUrl) photosCleared += 1

    const next = productSnapshotFromDraft(productDraftForImport(product, current), preserved)
    if (!current) {
      createProducts.push({ id: product.id, name: product.name })
      continue
    }
    const changes = diffRecord(next, productSnapshotFromDoc(current, preserved), productLabels).filter((item) => item !== "foto")
    if (changes.length > 0) {
      updateProducts.push({
        id: product.id,
        name: product.name,
        changes,
        keepsPhoto: Boolean(preserved),
      })
    }
  }

  const deactivateProducts: CasaCatalogIdRow[] = []
  for (const [id, current] of existingProducts) {
    if (expectedProductIds.has(id)) continue
    if (!current.active && !current.isVisible) continue
    deactivateProducts.push({ id, name: current.name })
  }

  return {
    categories: {
      create: createCategories,
      update: updateCategories,
      deactivate: deactivateCategories,
    },
    products: {
      create: createProducts,
      update: updateProducts,
      deactivate: deactivateProducts,
      photosPreserved,
      photosCleared,
    },
    totals: {
      categoriesCreate: createCategories.length,
      categoriesUpdate: updateCategories.length,
      categoriesDeactivate: deactivateCategories.length,
      productsCreate: createProducts.length,
      productsUpdate: updateProducts.length,
      productsDeactivate: deactivateProducts.length,
    },
  }
}

export { diffCasaCatalogImport }
export type { CasaCatalogImportDiff, CasaCatalogProductUpdateRow }