import type { Metadata } from "next"

import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaCartaPanel } from "@/components/casa/casa-carta-panel"
import { readCasaMenu } from "@/server/casa/catalog/read"

import "../../home.css"
import "../../carta/carta-navidad.css"

export const metadata: Metadata = {
  title: "Carta · Casa PIÙ",
  robots: { index: false, follow: false },
}

export default async function CasaCartaPage() {
  const menu = await readCasaMenu()

  return (
    <>
      <CasaCartaPanel source={menu.source} categories={menu.categories} products={menu.products} />
      <CasaFooter />
    </>
  )
}
