import "server-only"

import type { Category, Product } from "@/lib/catalog/types"
import { casaCatalogFixtureEnabled, casaFixtureCategories, casaFixtureProducts } from "@/lib/casa/catalog-fixture"
import { readCasaLocalPreviewMenu } from "@/lib/casa/catalog/local-preview"
import { CasaDataError } from "@/lib/casa/errors"
import { casaPreviewEnabled } from "@/lib/casa/preview"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { casaDocumentRef } from "@/server/casa/store"

import { readPublishedCasaCatalog } from "@/lib/casa/catalog"

type CasaMenu = {
  source: "fixture" | "preview" | "emulator" | "empty" | "error"
  categories: readonly Category[]
  products: readonly Product[]
}

function localPreviewMenu(): CasaMenu {
  const menu = readCasaLocalPreviewMenu()
  return { source: "preview", categories: menu.categories, products: menu.products }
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
    if (error instanceof CasaDataError) return casaPreviewEnabled() ? localPreviewMenu() : emptyMenu("empty")
    throw error
  }
  try {
    const snap = await casaDocumentRef("catalog", "public").get()
    if (!snap.exists) return casaPreviewEnabled() ? localPreviewMenu() : emptyMenu("empty")
    const published = readPublishedCasaCatalog(snap.data())
    if (!published) return casaPreviewEnabled() ? localPreviewMenu() : emptyMenu("empty")
    return { source: "emulator", categories: published.categories, products: published.products }
  } catch (error) {
    if (error instanceof CasaDataError) return emptyMenu("error")
    throw error
  }
}

export { readCasaMenu }
export type { CasaMenu }
