import { visitVenues, whatsappVenues } from "@/lib/site"

import type { Branch, BranchCapability } from "@/lib/branches/types"

function venue(id: "restaurant" | "casa") {
  const found = visitVenues.find((item) => item.id === id)
  if (!found) throw new Error(`Falta el local «${id}» en visitVenues.`)
  return found
}

function whatsapp(id: "restaurant" | "casa") {
  const found = whatsappVenues.find((item) => item.id === id)
  if (!found) throw new Error(`Falta el WhatsApp de «${id}».`)
  return found.href
}

function capabilities(on: boolean): Record<BranchCapability, boolean> {
  return {
    publicSite: on,
    publicReservations: on,
    publicCatalog: on,
    adminAccess: on,
    operations: on,
  }
}

const restaurantVenue = venue("restaurant")
const casaVenue = venue("casa")

/**
 * Registro provisional en código. Restaurant apunta a los documentos que ya usa.
 * Casa no tiene mesas, zonas ni horarios de reserva: eso se cargará después en el panel.
 * Ningún módulo de reservas o carta importa este archivo todavía.
 */
const branchRegistry: readonly Branch[] = [
  {
    id: "restaurant",
    name: restaurantVenue.name,
    slug: "restaurant",
    publicBasePath: "",
    status: "active",
    legacyPublicRoutes: true,
    capabilities: capabilities(true),
    address: {
      street: restaurantVenue.street,
      locality: restaurantVenue.locality,
      mapsQuery: restaurantVenue.mapsQuery,
    },
    whatsappHref: whatsapp("restaurant"),
    operations: {
      kind: "existing-firestore",
      settingsPath: "restaurantSettings/operations",
      catalogPath: "catalog/public",
    },
  },
  {
    id: "casa-piu",
    name: casaVenue.name,
    slug: "casa-piu",
    publicBasePath: "/casa",
    status: "disabled",
    legacyPublicRoutes: false,
    capabilities: capabilities(false),
    address: {
      street: casaVenue.street,
      locality: casaVenue.locality,
      mapsQuery: casaVenue.mapsQuery,
    },
    whatsappHref: whatsapp("casa"),
    operations: { kind: "unconfigured" },
  },
]

export { branchRegistry }
