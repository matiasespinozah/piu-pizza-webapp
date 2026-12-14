"use client"

import { CatalogApiProvider } from "@/components/features/admin/catalog/catalog-client"
import { CatalogEditor } from "@/components/features/admin/catalog/catalog-editor"
import { ProductImagePlaceholderProvider } from "@/components/features/menu/product-image-placeholder"
import { CASA_PRODUCT_PLACEHOLDER_SRC } from "@/lib/casa/catalog/placeholder"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import type { AdminCategory, AdminProduct } from "@/lib/catalog/types"

import { postCasaCatalogPhoto } from "@/components/features/casa/admin/casa-catalog-requests"

const headers = { "content-type": "application/json", [casaRequestHeader]: casaRequestValue }

async function postCasaCatalog(body: unknown) {
  try {
    const response = await fetch("/admin/casa/catalog", { method: "POST", headers, body: JSON.stringify(body) })
    const payload = (await response.json().catch(() => null)) as { message?: string; id?: string } | null
    if (!response.ok) return { ok: false as const, message: payload?.message || "No se pudo guardar." }
    return { ok: true as const, id: payload?.id }
  } catch {
    return { ok: false as const, message: "No se pudo guardar. Revisa la conexión." }
  }
}

const casaCatalogApi = {
  postCatalog: postCasaCatalog,
  postCatalogPhoto: postCasaCatalogPhoto,
}

function CasaCatalogEditor({ categories, products }: { categories: AdminCategory[]; products: AdminProduct[] }) {
  return (
    <ProductImagePlaceholderProvider src={CASA_PRODUCT_PLACEHOLDER_SRC}>
      <CatalogApiProvider value={casaCatalogApi}>
        <CatalogEditor categories={categories} products={products} />
      </CatalogApiProvider>
    </ProductImagePlaceholderProvider>
  )
}

export { CasaCatalogEditor }
