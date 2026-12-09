import Link from "next/link"

import { ProductImage } from "@/components/features/menu/product-image"
import { formatCLP } from "@/components/ui/price"
import type { Product } from "@/lib/catalog/types"

function HomeSuggestionCard({ suggestion, index, href }: { suggestion: Product; index: number; href: string }) {
  const order = String(index + 1).padStart(2, "0")

  return (
    <Link
      href={href}
      aria-label={`${suggestion.name}, ver en la carta`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-olive-line bg-surface-raised outline-none transition hover:border-olive-strong hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring"
    >
      <div className="relative">
        <ProductImage
          src={suggestion.imageUrl}
          variants={suggestion.imageVariants}
          name={suggestion.name}
          ratio="4/3"
          sizes="(max-width: 1024px) 78vw, 380px"
          className="w-full rounded-none bg-olive-wash motion-safe:transition motion-safe:duration-300 group-hover:scale-[1.02]"
        />
        <span className="absolute top-3 left-3 rounded-full bg-cream/90 px-2.5 py-1 font-label text-[0.6875rem] font-semibold tracking-[0.14em] text-olive">
          {order}
        </span>
      </div>

      <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
        <h3 className="font-heading text-[1.45rem] leading-[1.1] font-extrabold tracking-[-0.02em] text-olive">{suggestion.name}</h3>
        <p className="mt-2 flex-1 text-[0.9375rem] leading-[1.5] text-olive-strong">{suggestion.description}</p>
        <p className="mt-4 font-label text-xl font-bold tracking-[0.02em] text-terracotta tabular-nums">{formatCLP(suggestion.priceClp)}</p>
      </div>
    </Link>
  )
}

export { HomeSuggestionCard }