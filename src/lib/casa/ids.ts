import { CasaDataError } from "@/lib/casa/errors"

const CASA_BRANCH_ID = "casa-piu"

/**
 * Un segmento de ruta. Sin barras, sin puntos y sin espacios:
 * Firestore trataría una barra como otro documento.
 */
function requireDocumentId(value: unknown) {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()) {
    throw new CasaDataError("invalid-id")
  }
  if (/[/\\]|%2f|\.\.|\0/i.test(value)) throw new CasaDataError("escape")
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)) throw new CasaDataError("invalid-id")
  return value
}

function requireCasaBranch(value: unknown) {
  if (value !== CASA_BRANCH_ID) throw new CasaDataError("wrong-branch")
  return CASA_BRANCH_ID
}

/** Fecha ISO usada como id de día. No se acepta otro calendario ni una ruta. */
function requireVisitDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new CasaDataError("invalid-id")
  return requireDocumentId(value)
}

export { CASA_BRANCH_ID, requireCasaBranch, requireDocumentId, requireVisitDate }
