import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { planCasaCatalogImport } from "@/lib/casa/catalog-import-plan"
import type { Category, Product } from "@/lib/catalog/types"

const catalogPath = resolve(process.cwd(), "data/catalog/carta_casa_piu.json")

let cached: { categories: readonly Category[]; products: readonly Product[] } | null = null

/**
 * Carta versionada para revisar Casa en local con `PIU_CASA_PREVIEW=on`
 * sin emulador ni `PIU_FIREBASE_DATA`. No escribe en Firestore.
 */
function readCasaLocalPreviewMenu(): { categories: readonly Category[]; products: readonly Product[] } {
  if (cached) return cached
  const raw = JSON.parse(readFileSync(catalogPath, "utf8")) as unknown
  const plan = planCasaCatalogImport(raw)
  cached = {
    categories: plan.categories.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      sortOrder: category.sortOrder,
      isVisible: category.isVisible,
    })),
    products: plan.products.map((product) => ({
      id: product.id,
      categoryId: product.categoryId,
      name: product.name,
      description: product.description,
      priceClp: product.priceClp,
      imageUrl: null,
      availability: product.availability,
      isFeatured: product.isFeatured,
      sortOrder: product.sortOrder,
    })),
  }
  return cached
}

export { readCasaLocalPreviewMenu }