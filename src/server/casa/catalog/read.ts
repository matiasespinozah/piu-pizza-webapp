import "server-only"

import type { Category, Product } from "@/lib/catalog/types"
import { casaCatalogFixtureEnabled, casaFixtureCategories, casaFixtureProducts } from "@/lib/casa/catalog-fixture"
import { CasaDataError } from "@/lib/casa/errors"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { casaDocumentRef } from "@/server/casa/store"

import { readPublishedCasaCatalog } from "@/lib/casa/catalog"

type CasaMenu = {
  source: "fixture" | "emulator" | "empty" | "error"
  categories: readonly Category[]
  products: readonly Product[]
}

function emptyMenu(source: CasaMenu["source"]): CasaMenu {
  return { source, categories: [], products: [] }
}

async function readCasaMenu(): Promise<CasaMenu> {
  if (casaCatalogFixtureEnabled()) {
    return { source: "fixture", categories: casaFixtureCategories, products: casaFixtureProducts }
  }
  try {
    assertCasaDataTarget()
  } catch (error) {
    if (error instanceof CasaDataError) return emptyMenu("empty")
    throw error
  }
  try {
    const snap = await casaDocumentRef("catalog", "public").get()
    if (!snap.exists) return emptyMenu("empty")
    const published = readPublishedCasaCatalog(snap.data())
    if (!published) return emptyMenu("empty")
    return { source: "emulator", categories: published.categories, products: published.products }
  } catch (error) {
    if (error instanceof CasaDataError) return emptyMenu("error")
    throw error
  }
}

export { readCasaMenu }
export type { CasaMenu }
