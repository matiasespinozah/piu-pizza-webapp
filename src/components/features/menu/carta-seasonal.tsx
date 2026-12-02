"use client"

import * as React from "react"

import { CartaFestiveLights } from "@/components/features/menu/carta-festive-lights"
import { CartaSideGarlands } from "@/components/features/menu/carta-side-garlands"
import { CartaSnowfall } from "@/components/features/menu/carta-snowfall"
import { CartaVisitMeter } from "@/components/features/menu/carta-visit"
import { MenuExplorer } from "@/components/features/menu/menu-explorer"
import { MenuHeader } from "@/components/features/menu/menu-header"
import { isCartaNavidadSeason } from "@/lib/seasonal/carta-navidad"
import { readMenuDockedForStore, subscribeMenuDock } from "@/lib/seasonal/carta-menu-dock"
import type { Category, Product } from "@/lib/catalog/types"

function subscribeToSeason() {
  return () => {}
}

function readCartaSeason() {
  return isCartaNavidadSeason(new Date())
}

function CartaSeasonalProvider({ children }: { children: React.ReactNode }) {
  const seasonal = React.useSyncExternalStore(subscribeToSeason, readCartaSeason, () => false)
  const menuDocked = React.useSyncExternalStore(subscribeMenuDock, readMenuDockedForStore, () => false)

  return (
    <div
      className={seasonal ? "carta-navidad-theme relative bg-cream" : "relative bg-cream"}
      data-lights-collapsed={seasonal && menuDocked ? "" : undefined}
      data-menu-docked={seasonal && menuDocked ? "" : undefined}
    >
      {children}
    </div>
  )
}

function useCartaSeasonal() {
  return React.useSyncExternalStore(subscribeToSeason, readCartaSeason, () => false)
}

function CartaNavidadDecor() {
  const seasonal = useCartaSeasonal()
  if (!seasonal) return null
  return (
    <>
      <CartaSnowfall />
      <CartaFestiveLights />
    </>
  )
}

function CartaMainPanel({
  categories,
  products,
}: {
  categories: readonly Category[]
  products: readonly Product[]
}) {
  const seasonal = useCartaSeasonal()

  return (
    <div className="relative z-10 overflow-x-clip">
      {seasonal ? <CartaSideGarlands /> : null}
      <main
        className={
          seasonal
            ? "pt-[calc(env(safe-area-inset-top)+7.35rem)]"
            : "pt-[calc(env(safe-area-inset-top)+4rem)]"
        }
      >
        <MenuHeader seasonal={seasonal} />
        <CartaVisitMeter />
        <MenuExplorer categories={categories} products={products} seasonal={seasonal} />
      </main>
    </div>
  )
}

export { CartaMainPanel, CartaNavidadDecor, CartaSeasonalProvider }