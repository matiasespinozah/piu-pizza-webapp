"use client"

import * as React from "react"

import { ProductCardShowcase } from "@/components/features/menu/product-card-showcase"
import { ProductDetailDialog } from "@/components/features/menu/product-detail-dialog"
import type { Product } from "@/lib/catalog/types"

function ProductList({ products }: { products: readonly Product[] }) {
  const [selected, setSelected] = React.useState<Product | null>(null)

  return (
    <>
      <ul className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:gap-8">
        {products.map((product, index) => (
          <li key={product.id} className="hero-rise" style={{ animationDelay: `${Math.min(index, 6) * 70}ms` }}>
            <button
              type="button"
              onClick={() => setSelected(product)}
              aria-haspopup="dialog"
              aria-label={product.availability === "available" ? `Ver detalle de ${product.name}` : `Ver detalle de ${product.name}, agotado`}
              className="block w-full cursor-pointer text-left outline-none transition-transform duration-200 hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-olive motion-reduce:hover:scale-100"
            >
              <ProductCardShowcase product={product} eagerImage={index < 6} />
            </button>
          </li>
        ))}
      </ul>
      <ProductDetailDialog product={selected} onClose={() => setSelected(null)} />
    </>
  )
}

export { ProductList }