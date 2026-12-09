import type { Category } from "@/lib/catalog/types"

type CartaPath = "/carta" | "/casa/carta"

function categorySlugFor(categories: readonly Category[], categoryId: string): string {
  return categories.find((category) => category.id === categoryId)?.slug ?? categoryId
}

/** Misma convención que `MenuExplorer`: `/carta#pastas` abre esa categoría. */
function cartaCategoryHref(cartaPath: CartaPath, categories: readonly Category[], categoryId: string): string {
  const slug = categorySlugFor(categories, categoryId)
  return `${cartaPath}#${encodeURIComponent(slug)}`
}

export { cartaCategoryHref, categorySlugFor }
export type { CartaPath }