"use client"

import * as React from "react"

import { CasaHeader } from "@/components/casa/casa-header"
import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { CartaFestiveLights } from "@/components/features/menu/carta-festive-lights"
import { CartaSideGarlands } from "@/components/features/menu/carta-side-garlands"
import { CartaSnowfall } from "@/components/features/menu/carta-snowfall"
import { MenuExplorer } from "@/components/features/menu/menu-explorer"
import { MenuHeader } from "@/components/features/menu/menu-header"
import { Container } from "@/components/ui/layout"
import { isCartaNavidadSeason } from "@/lib/seasonal/carta-navidad"
import { readMenuDockedForStore, subscribeMenuDock } from "@/lib/seasonal/carta-menu-dock"
import type { Category, Product } from "@/lib/catalog/types"

function subscribeToSeason() {
  return () => {}
}

function readCartaSeason() {
  return isCartaNavidadSeason(new Date())
}

function CasaCartaPanel({
  source,
  categories,
  products,
}: {
  source: "fixture" | "emulator" | "empty" | "error"
  categories: readonly Category[]
  products: readonly Product[]
}) {
  const seasonal = React.useSyncExternalStore(subscribeToSeason, readCartaSeason, readCartaSeason)
  const menuDocked = React.useSyncExternalStore(subscribeMenuDock, readMenuDockedForStore, () => false)
  const hasMenu = categories.length > 0

  return (
    <div
      className={seasonal ? "carta-navidad-theme relative bg-cream" : "relative bg-cream"}
      data-lights-collapsed={seasonal && menuDocked ? "" : undefined}
      data-menu-docked={seasonal && menuDocked ? "" : undefined}
    >
      <CasaVisitMeter surface="casa-carta" />
      {seasonal ? (
        <>
          <CartaSnowfall />
          <CartaFestiveLights />
        </>
      ) : null}
      <CasaHeader page="carta" />
      <div className="relative z-10 overflow-x-clip">
        {seasonal ? <CartaSideGarlands /> : null}
        <main className={seasonal ? "pt-[calc(env(safe-area-inset-top)+7.35rem)]" : "pt-[calc(env(safe-area-inset-top)+4rem)]"}>
          {source === "fixture" ? (
            <p className="bg-olive px-5 py-2 text-center text-sm text-cream">Datos de prueba. Esta no es la carta real de Casa PIÙ.</p>
          ) : null}
          <MenuHeader seasonal={seasonal} />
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
              <p className="mt-3 max-w-xl text-base text-olive-strong">Cuando se publique su catálogo, aparecerá aquí. No se usa la carta del restaurante.</p>
            </Container>
          )}
        </main>
      </div>
    </div>
  )
}

export { CasaCartaPanel }
