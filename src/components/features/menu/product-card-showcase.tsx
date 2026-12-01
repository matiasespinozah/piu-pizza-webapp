import { StarIcon } from "lucide-react"

import { ProductImage } from "@/components/features/menu/product-image"
import { formatCLP } from "@/components/ui/price"
import type { Product } from "@/lib/catalog/types"

/** Tarjeta con foto protagonista, como la carta móvil de referencia. */
function ProductCardShowcase({ product, eagerImage = false }: { product: Product; eagerImage?: boolean }) {
  const soldOut = product.availability !== "available"

  return (
    <article className="overflow-hidden rounded-2xl border border-olive-line bg-surface-raised shadow-lift">
      <div className="relative">
        <ProductImage
          src={product.imageUrl}
          name={product.name}
          ratio="4/3"
          sizes="(max-width: 1024px) 100vw, 520px"
          className="w-full rounded-none bg-olive-wash"
          priority={eagerImage}
        />
        <div
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-olive/75 via-olive/15 to-transparent"
          aria-hidden
        />
        {product.isFeatured ? (
          <span className="absolute top-3 left-3 inline-flex min-h-7 max-w-[calc(100%-1.5rem)] items-center gap-1 rounded-md bg-terracotta px-2.5 py-1 font-label text-[0.625rem] font-bold tracking-[0.12em] text-cream uppercase">
            <StarIcon className="size-3 shrink-0 fill-cream" aria-hidden />
            Recomendada del chef
          </span>
        ) : null}
        {soldOut ? (
          <span className="absolute top-3 right-3 rounded-md bg-olive px-2.5 py-1 font-label text-[0.625rem] font-bold tracking-[0.12em] text-cream uppercase">
            Agotado
          </span>
        ) : null}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-4 pt-10">
          <h3 className="max-w-[65%] font-heading text-[clamp(1.35rem,4.5vw,1.65rem)] leading-none font-extrabold tracking-[-0.02em] text-cream uppercase">
            {product.name}
          </h3>
          <p className="shrink-0 rounded-full bg-cream/95 px-3 py-1.5 font-label text-base font-bold tracking-[0.02em] text-terracotta tabular-nums shadow-tactile">
            {formatCLP(product.priceClp)}
          </p>
        </div>
      </div>
      {product.description ? (
        <p className="px-4 py-4 text-[0.9375rem] leading-[1.5] text-olive-strong sm:px-5 sm:py-5">{product.description}</p>
      ) : (
        <div className="h-2" aria-hidden />
      )}
    </article>
  )
}

export { ProductCardShowcase }