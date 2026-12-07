import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"

import { CasaCartaMainPanel } from "@/components/casa/casa-carta-main-panel"
import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CartaNavidadDecor, CartaSeasonalProvider } from "@/components/features/menu/carta-seasonal"
import { readCasaMenu } from "@/server/casa/catalog/read"

import "../../home.css"
import "../../carta/carta-navidad.css"

export const metadata: Metadata = {
  title: "Carta · Casa PIÙ",
  robots: { index: false, follow: false },
}

async function CasaCartaLive() {
  await connection()
  const menu = await readCasaMenu()
  const emptyMessage =
    menu.source === "error"
      ? "No se pudo leer la carta de Casa PIÙ."
      : menu.source === "fixture"
        ? null
        : menu.categories.length === 0
          ? "La carta de Casa PIÙ todavía no tiene productos."
          : null

  return (
    <>
      <CasaHeader page="carta" />
      <CasaCartaMainPanel
        categories={menu.categories}
        products={menu.products}
        emptyMessage={emptyMessage}
      />
      <CasaFooter />
    </>
  )
}

export default function CasaCartaPage() {
  return (
    <Suspense fallback={null}>
      <CartaSeasonalProvider>
        <CartaNavidadDecor />
        <CasaCartaLive />
      </CartaSeasonalProvider>
    </Suspense>
  )
}