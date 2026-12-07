"use client"

import * as React from "react"

import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { CartaSideGarlands } from "@/components/features/menu/carta-side-garlands"
import { MenuExplorer } from "@/components/features/menu/menu-explorer"
import { MenuHeader } from "@/components/features/menu/menu-header"
import { Container } from "@/components/ui/layout"
import { isCartaNavidadSeason } from "@/lib/seasonal/carta-navidad"
import type { Category, Product } from "@/lib/catalog/types"

function subscribeToSeason() {
  return () => {}
}

function readCartaSeason() {
  return isCartaNavidadSeason(new Date())
}

/** Misma estructura que `CartaMainPanel` de Restaurant, con medidor de visitas de Casa. */
function CasaCartaMainPanel({
  categories,
  products,
  emptyMessage,
}: {
  categories: readonly Category[]
  products: readonly Product[]
  emptyMessage?: string | null
}) {
  const seasonal = React.useSyncExternalStore(subscribeToSeason, readCartaSeason, readCartaSeason)
  const hasMenu = categories.length > 0

  return (
    <div className="relative z-10 overflow-x-clip">
      {seasonal ? <CartaSideGarlands /> : null}
      <main
        className={
          seasonal ? "pt-[calc(env(safe-area-inset-top)+7.35rem)]" : "pt-[calc(env(safe-area-inset-top)+4rem)]"
        }
      >
        <MenuHeader seasonal={seasonal} />
        <CasaVisitMeter surface="casa-carta" />
        {hasMenu ? (
          <MenuExplorer categories={categories} products={products} seasonal={seasonal} />
        ) : (
          <Container className="pb-24">
            <p className="max-w-xl font-heading text-2xl font-bold text-olive">
              {emptyMessage ?? "La carta de Casa PIÙ todavía no tiene productos."}
            </p>
          </Container>
        )}
      </main>
    </div>
  )
}

export { CasaCartaMainPanel }