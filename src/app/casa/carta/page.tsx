import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"

import { CasaCartaMainPanel } from "@/components/casa/casa-carta-main-panel"
import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CartaNavidadDecor, CartaSeasonalProvider } from "@/components/features/menu/carta-seasonal"
import { casaPublicSiteEnabled } from "@/lib/casa/preview"
import { readCasaMenu } from "@/server/casa/catalog/read"

import "../../home.css"
import "../../carta/carta-navidad.css"

const publicSite = casaPublicSiteEnabled()

export const metadata: Metadata = publicSite
  ? {
      title: "Carta · Casa PIÙ",
      description: "Explora la carta de Casa PIÙ: pizzas, cafetería y pastelería para compartir.",
      alternates: { canonical: "/casa/carta" },
      robots: { index: true, follow: true },
      openGraph: {
        url: "/casa/carta",
        title: "Carta · Casa PIÙ",
        description: "Explora la carta de Casa PIÙ.",
        locale: "es_CL",
        type: "website",
      },
    }
  : {
      title: "Carta · Casa PIÙ",
      robots: { index: false, follow: false },
    }

async function CasaCartaLive() {
  await connection()
  const menu = await readCasaMenu()
  return (
    <>
      <CasaCartaMainPanel source={menu.source} categories={menu.categories} products={menu.products} />
      <CasaFooter />
    </>
  )
}

export default function CasaCartaPage() {
  return (
    <CartaSeasonalProvider>
      <CartaNavidadDecor />
      <CasaHeader page="carta" />
      <Suspense fallback={null}>
        <CasaCartaLive />
      </Suspense>
    </CartaSeasonalProvider>
  )
}