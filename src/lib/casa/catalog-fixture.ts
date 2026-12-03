import type { Category, Product } from "@/lib/catalog/types"

import { casaPreviewEnabled } from "@/lib/casa/preview"

/**
 * Carta ficticia para revisar la maqueta. No son platos ni precios de Casa PIÙ.
 * Solo entra si la preview local ya está encendida y se pide el fixture aparte.
 */
const casaFixtureCategories: readonly Category[] = [
  { id: "prueba-horno", slug: "prueba-horno", name: "Prueba · Horno", description: "Categoría ficticia.", sortOrder: 1, isVisible: true },
  { id: "prueba-mesa", slug: "prueba-mesa", name: "Prueba · Mesa", description: "Categoría ficticia.", sortOrder: 2, isVisible: true },
]

const casaFixtureProducts: readonly Product[] = [
  {
    id: "prueba-alfa",
    categoryId: "prueba-horno",
    name: "Prueba alfa",
    description: "Dato de prueba. No es un plato de Casa PIÙ.",
    priceClp: 1000,
    imageUrl: null,
    availability: "available",
    isFeatured: true,
    sortOrder: 1,
  },
  {
    id: "prueba-beta",
    categoryId: "prueba-horno",
    name: "Prueba beta",
    description: "Dato de prueba, marcado agotado.",
    priceClp: 2000,
    imageUrl: null,
    availability: "unavailable",
    isFeatured: false,
    sortOrder: 2,
  },
  {
    id: "prueba-gamma",
    categoryId: "prueba-mesa",
    name: "Prueba gamma",
    description: "Dato de prueba de otra categoría.",
    priceClp: 3000,
    imageUrl: null,
    availability: "available",
    isFeatured: false,
    sortOrder: 1,
  },
]

function casaCatalogFixtureEnabled(env: Record<string, string | undefined> = process.env) {
  return casaPreviewEnabled(env) && env.PIU_CASA_CATALOG_FIXTURE === "on"
}

export { casaCatalogFixtureEnabled, casaFixtureCategories, casaFixtureProducts }
