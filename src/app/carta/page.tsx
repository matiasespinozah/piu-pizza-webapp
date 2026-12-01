import type { Metadata } from "next"

import { PublicSiteFooter } from "@/components/features/layout/public-site-footer"
import { CartaMainPanel, CartaNavidadDecor, CartaSeasonalProvider } from "@/components/features/menu/carta-seasonal"
import { SiteHeader } from "@/components/features/site-header"
import { getPublicCatalog } from "@/server/dal/catalog"

import "../home.css"
import "./carta-navidad.css"

export const metadata: Metadata = {
  title: "Carta",
  description: "Explora la carta de PIÙ Pizza & Dolce: sabores para compartir, momentos para recordar.",
  alternates: { canonical: "/carta" },
  openGraph: {
    url: "/carta",
    images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630, alt: "El local de PIÙ Pizza & Dolce" }],
    title: "Carta · PIÙ",
    description: "Explora la carta de PIÙ Pizza & Dolce.",
    locale: "es_CL",
    type: "website",
  },
}

export default async function CartaPage() {
  const { categories, products } = await getPublicCatalog()

  return (
    <CartaSeasonalProvider>
      <CartaNavidadDecor />
      <SiteHeader page="carta" />
      <CartaMainPanel categories={categories} products={products} />
      <PublicSiteFooter />
    </CartaSeasonalProvider>
  )
}