"use client"

import * as React from "react"

import { CartaFestiveLights } from "@/components/features/menu/carta-festive-lights"
import { CartaSnowfall } from "@/components/features/menu/carta-snowfall"
import { CartaVisitMeter } from "@/components/features/menu/carta-visit"
import { MenuExplorer } from "@/components/features/menu/menu-explorer"
import { MenuHeader } from "@/components/features/menu/menu-header"
import { isCartaNavidadSeason } from "@/lib/seasonal/carta-navidad"
import type { Category, Product } from "@/lib/catalog/types"

const lightsScrollThreshold = 48

function subscribeToSeason() {
  return () => {}
}

function readCartaSeason() {
  return isCartaNavidadSeason(new Date())
}

function subscribeScroll(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {}
  const onScroll = () => onStoreChange()
  window.addEventListener("scroll", onScroll, { passive: true })
  return () => window.removeEventListener("scroll", onScroll)
}

function readLightsCollapsed() {
  if (typeof window === "undefined") return false
  return window.scrollY > lightsScrollThreshold
}

function CartaSeasonalProvider({ children }: { children: React.ReactNode }) {
  const seasonal = React.useSyncExternalStore(subscribeToSeason, readCartaSeason, () => false)
  const lightsCollapsed = React.useSyncExternalStore(subscribeScroll, readLightsCollapsed, () => false)

  return (
    <div
      className={seasonal ? "carta-navidad-theme relative bg-cream" : "relative bg-cream"}
      data-lights-collapsed={seasonal && lightsCollapsed ? "" : undefined}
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