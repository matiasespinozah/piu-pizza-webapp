import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"

import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaCartaPanel } from "@/components/casa/casa-carta-panel"
import { casaProductionEnabled } from "@/lib/casa/target"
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
  return (
    <>
      <CasaCartaPanel source={menu.source} categories={menu.categories} products={menu.products} />
      <CasaFooter />
    </>
  )
}

export default async function CasaCartaPage() {
  if (casaProductionEnabled()) {
    return (
      <Suspense fallback={null}>
        <CasaCartaLive />
      </Suspense>
    )
  }
  await connection()
  const menu = await readCasaMenu()
  return (
    <>
      <CasaCartaPanel source={menu.source} categories={menu.categories} products={menu.products} />
      <CasaFooter />
    </>
  )
}
