import type { Product } from "@/lib/catalog/types"

function casaChefSuggestions(products: readonly Product[]): Product[] {
  const featured = products.filter((product) => product.isFeatured)
  if (featured.length >= 3) return featured.slice(0, 3)
  const pizzas = products.filter(
    (product) => product.categoryId === "pizzeria-clasica" || product.categoryId === "pizzeria-especial",
  )
  if (pizzas.length >= 3) return pizzas.slice(0, 3)
  return products.slice(0, 3)
}

export { casaChefSuggestions }