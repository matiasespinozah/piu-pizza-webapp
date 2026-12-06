import { CasaDataError } from "@/lib/casa/errors"
import { CASA_BRANCH_ID, requireCasaBranch, requireDocumentId, requireVisitDate } from "@/lib/casa/ids"

/**
 * Nombres propios de Casa PIÙ. No se importan las constantes de Restaurant:
 * aunque el texto coincida, la ruta siempre cuelga de branches/casa-piu.
 * reservationRate y reservationStatusRate cubren el límite de intentos.
 * metricsCarta evita que una métrica futura caiga en la colección raíz.
 * combinations, blocks y exceptions son configuración de Casa.
 * coordination: `operations` ordena configuración; `YYYY-MM-DD` ordena reservas del día.
 * reservationIdempotency guarda la credencial cifrada del reintento, no el token en claro.
 * reservationCodes hace único el código CASA- dentro de Casa.
 * memberships guarda el acceso de un trabajador a Casa y no altera su rol de Restaurant.
 * invitations guarda invitaciones de Casa. No escribe las invitaciones ni los claims de Restaurant.
 * Un bloqueo no es un hold: reservationHolds queda reservado y el motor no crea holds.
 */
const casaCollections = [
  "reservations",
  "reservationDays",
  "reservationHolds",
  "reservationAccess",
  "reservationRate",
  "reservationStatusRate",
  "reservationIdempotency",
  "reservationCodes",
  "coordination",
  "memberships",
  "invitations",
  "tables",
  "zones",
  "combinations",
  "blocks",
  "exceptions",
  "categories",
  "products",
  "settings",
  "catalog",
  "metricsDays",
  "metricsCarta",
  "reservationMail",
  "staffNotifications",
  "auditLogs",
  "sessionRevocations",
  "sessionBindings",
  "system",
] as const

type CasaCollection = (typeof casaCollections)[number]

const casaFixedDocumentIds = {
  settings: "operations",
  catalog: "public",
} as const

function requireCasaCollection(value: unknown): CasaCollection {
  if (typeof value !== "string" || !casaCollections.includes(value as CasaCollection)) {
    throw new CasaDataError("unknown-collection")
  }
  return value as CasaCollection
}

function casaCollectionPath(collection: CasaCollection) {
  requireCasaBranch(CASA_BRANCH_ID)
  const name = requireCasaCollection(collection)
  const path = `branches/${CASA_BRANCH_ID}/${name}`
  return assertCasaPath(path)
}

function casaDocumentPath(collection: CasaCollection, id: string) {
  const documentId = requireDocumentId(id)
  if (collection === "settings" && documentId !== casaFixedDocumentIds.settings) {
    throw new CasaDataError("invalid-id")
  }
  if (collection === "catalog" && documentId !== casaFixedDocumentIds.catalog) {
    throw new CasaDataError("invalid-id")
  }
  if (collection === "system" && documentId !== "mailSweep") {
    throw new CasaDataError("invalid-id")
  }
  if (collection === "reservationDays" || collection === "metricsDays" || collection === "metricsCarta") requireVisitDate(documentId)
  if (collection === "coordination" && documentId !== "operations") requireVisitDate(documentId)
  if (collection === "reservationHolds" && !/^\d{4}-\d{2}-\d{2}_[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(documentId)) {
    throw new CasaDataError("invalid-id")
  }
  return assertCasaPath(`${casaCollectionPath(collection)}/${documentId}`)
}

/** El hold no hereda el id `fecha_salon` de Restaurant. La zona entra como id ya validado. */
function casaHoldDocumentId(date: string, zoneId: string) {
  return requireDocumentId(`${requireVisitDate(date)}_${requireDocumentId(zoneId)}`)
}

function casaHoldPath(date: string, zoneId: string) {
  return casaDocumentPath("reservationHolds", casaHoldDocumentId(date, zoneId))
}

function casaDayPath(date: string) {
  return casaDocumentPath("reservationDays", requireVisitDate(date))
}

function assertCasaPath(path: string) {
  const parts = path.split("/")
  if (parts.some((part) => part.length === 0)) throw new CasaDataError("escape")
  if (parts.length !== 3 && parts.length !== 4) throw new CasaDataError("escape")
  if (parts[0] !== "branches" || parts[1] !== CASA_BRANCH_ID) throw new CasaDataError("escape")
  requireCasaCollection(parts[2])
  if (parts[3] !== undefined) requireDocumentId(parts[3])
  return path
}

export { casaCollectionPath, casaCollections, casaDayPath, casaDocumentPath, casaFixedDocumentIds, casaHoldDocumentId, casaHoldPath, requireCasaCollection }
export type { CasaCollection }
