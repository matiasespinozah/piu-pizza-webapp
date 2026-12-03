/**
 * Capacidades que más adelante se podrán apagar por establecimiento.
 * En este hito nadie las consulta: el sitio sigue el código que ya está en producción.
 */
const branchCapabilities = [
  "publicSite",
  "publicReservations",
  "publicCatalog",
  "adminAccess",
  "operations",
] as const

type BranchCapability = (typeof branchCapabilities)[number]

type BranchStatus = "active" | "disabled"

/** Dónde vive hoy la operación. No copia horarios ni mesas a una segunda fuente. */
type BranchOperations =
  | {
      kind: "existing-firestore"
      settingsPath: "restaurantSettings/operations"
      catalogPath: "catalog/public"
    }
  | { kind: "unconfigured" }

type BranchAddress = {
  street: string
  locality: string
  mapsQuery: string
}

type Branch = {
  /** Identificador inmutable. No es el slug público. */
  id: string
  name: string
  /** Vacío solo en Restaurant: sus URLs históricas no llevan prefijo. */
  publicBasePath: "" | "/casa"
  slug: string
  status: BranchStatus
  /** True solo en el local que hoy responde `/`, `/carta` y `/reservas`. */
  legacyPublicRoutes: boolean
  capabilities: Record<BranchCapability, boolean>
  address: BranchAddress
  /** Enlace de WhatsApp que ya está publicado. No se inventa otro teléfono. */
  whatsappHref: string
  operations: BranchOperations
}

export { branchCapabilities }
export type { Branch, BranchAddress, BranchCapability, BranchOperations, BranchStatus }
