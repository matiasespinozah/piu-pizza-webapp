import type { Metadata } from "next"

import { CasaCatalogEditor } from "@/components/features/casa/admin/casa-catalog"
import { Heading, Text } from "@/components/ui/typography"
import { readCasaCatalogBoard } from "@/server/casa/admin/catalog"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"

export const instant = false

export const metadata: Metadata = { title: "Carta" }

export default async function CasaCartaPage() {
  await requireCasaSection("carta")
  const identity = await readCasaSession()
  if (!identity) {
    return (
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <Heading as="h1" size="h3">
          Carta
        </Heading>
        <Text>No se pudo abrir la sesión de Casa PIÙ.</Text>
      </section>
    )
  }

  let catalog: Awaited<ReturnType<typeof readCasaCatalogBoard>> | null = null
  try {
    catalog = await readCasaCatalogBoard(identity)
  } catch {
    catalog = null
  }
  if (!catalog) {
    return (
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <Heading as="h1" size="h3">
          Carta
        </Heading>
        <Text>Este proceso no está conectado a Firestore. Aquí no se escribe la carta de Casa PIÙ.</Text>
      </section>
    )
  }
  return <CasaCatalogEditor categories={catalog.categories} products={catalog.products} />
}