"use client"

import * as React from "react"

import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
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

function useCartaSeasonal() {
  return React.useSyncExternalStore(subscribeToSeason, readCartaSeason, () => false)
}

function CasaCartaMainPanel({
  source,
  categories,
  products,
}: {
  source: "fixture" | "emulator" | "empty" | "error"
  categories: readonly Category[]
  products: readonly Product[]
}) {
  const seasonal = useCartaSeasonal()
  const hasMenu = categories.length > 0

  return (
    <div className="relative z-10 overflow-x-clip">
      <main
        className={
          seasonal
            ? "pt-[calc(env(safe-area-inset-top)+7.35rem)]"
            : "pt-[calc(env(safe-area-inset-top)+4rem)]"
        }
      >
        {source === "fixture" ? (
          <p className="bg-olive px-5 py-2 text-center text-sm text-cream">
            Datos de prueba. Esta no es la carta real de Casa PIÙ.
          </p>
        ) : null}
        <MenuHeader seasonal={seasonal} />
        <CasaVisitMeter surface="casa-carta" />
        {source === "error" ? (
          <Container className="pb-24">
            <p className="max-w-xl font-heading text-2xl font-bold text-olive">No se pudo leer la carta de Casa PIÙ.</p>
            <p className="mt-3 max-w-xl text-base text-olive-strong">No se muestran productos de otro local.</p>
          </Container>
        ) : hasMenu ? (
          <MenuExplorer categories={categories} products={products} seasonal={seasonal} />
        ) : (
          <Container className="pb-24">
            <p className="max-w-xl font-heading text-2xl font-bold text-olive">La carta de Casa PIÙ todavía no tiene productos.</p>
            <p className="mt-3 max-w-xl text-base text-olive-strong">
              Cuando se publique su catálogo, aparecerá aquí. No se usa la carta del restaurante.
            </p>
          </Container>
        )}
      </main>
    </div>
  )
}

export { CasaCartaMainPanel }
