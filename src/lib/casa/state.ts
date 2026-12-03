import { requireBranch } from "@/lib/branches/resolve"

import { CasaDataError } from "@/lib/casa/errors"
import { CASA_BRANCH_ID } from "@/lib/casa/ids"

/**
 * Lo que todavía no existe queda en null.
 * Null no se reemplaza por mesas, zonas, horarios ni teléfonos de Restaurant.
 */
const casaPendingConfiguration = {
  zones: null,
  tables: null,
  capacity: null,
  hours: null,
  products: null,
  prices: null,
  catalog: null,
  notifications: null,
} as const

function casaBranchSnapshot() {
  const branch = requireBranch(CASA_BRANCH_ID)
  return {
    id: branch.id,
    status: branch.status,
    operations: branch.operations.kind,
    publicSite: branch.capabilities.publicSite,
    publicReservations: branch.capabilities.publicReservations,
    publicCatalog: branch.capabilities.publicCatalog,
    adminAccess: branch.capabilities.adminAccess,
    configuration: casaPendingConfiguration,
  }
}

/**
 * Reservar, publicar carta o abrir el admin exige un local activo y configurado.
 * Hoy Casa está apagada. Si más adelante se enciende sin configuración, tampoco
 * se leen las colecciones de Restaurant: la operación sigue rechazada.
 */
function assertCasaReadyForOperations() {
  const branch = casaBranchSnapshot()
  if (branch.status !== "active") throw new CasaDataError("disabled")
  throw new CasaDataError("unconfigured")
}

export { assertCasaReadyForOperations, casaBranchSnapshot, casaPendingConfiguration }
