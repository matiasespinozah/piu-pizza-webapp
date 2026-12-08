import type { Product } from "@/lib/catalog/types"

const CASA_HOME_CAFE_CATEGORY_ID = "cafeteria"

function casaCafeteriaProducts(products: readonly Product[]): Product[] {
  return products.filter((product) => product.categoryId === CASA_HOME_CAFE_CATEGORY_ID).slice(0, 3)
}

export { CASA_HOME_CAFE_CATEGORY_ID, casaCafeteriaProducts }