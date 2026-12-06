import type { CasaCatalogCategory, CasaCatalogProduct } from "@/lib/casa/catalog"
import type { CasaCatalogImportPlan } from "@/lib/casa/catalog-import-plan"

/** Alta inicial: el plan ya trae activo, visible y disponible. Reimportación: conserva ajustes del personal. */
function categoryDraftForImport(
  draft: CasaCatalogImportPlan["categories"][number],
  current: CasaCatalogCategory | undefined,
) {
  if (!current) return draft
  return { ...draft, active: current.active, isVisible: current.isVisible }
}

function productDraftForImport(
  draft: CasaCatalogImportPlan["products"][number],
  current: CasaCatalogProduct | undefined,
) {
  if (!current) return draft
  return {
    ...draft,
    priceClp: current.priceClp,
    availability: current.availability,
    active: current.active,
    isVisible: current.isVisible,
    isFeatured: current.isFeatured,
  }
}

export { categoryDraftForImport, productDraftForImport }