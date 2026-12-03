import "server-only"

import { parseCasaFixture } from "@/lib/casa/contracts"
import { CasaDataError } from "@/lib/casa/errors"
import {
  casaDocumentPath,
  casaHoldDocumentId,
  requireCasaCollection,
  type CasaCollection,
} from "@/lib/casa/locations"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

/**
 * Referencia construida solo con constantes y un id ya validado.
 * No hay un parámetro de ruta libre ni se usan las colecciones raíz.
 */
function casaDocumentRef(collection: CasaCollection, id: string) {
  assertCasaDataTarget()
  const name = requireCasaCollection(collection)
  const path = casaDocumentPath(name, id)
  const documentId = path.split("/")[3]
  if (!documentId) throw new CasaDataError("escape")
  return getDb().collection("branches").doc("casa-piu").collection(name).doc(documentId)
}

async function readCasaDocument(collection: CasaCollection, id: string) {
  const snap = await casaDocumentRef(collection, id).get()
  if (!snap.exists) return null
  return parseCasaFixture(collection, snap.data())
}

/** Solo documentos marcados como prueba. Un documento real de operación no pasa el contrato. */
async function writeCasaFixture(collection: CasaCollection, id: string, data: unknown) {
  const name = requireCasaCollection(collection)
  const parsed = parseCasaFixture(name, data)
  if (name === "reservationHolds") {
    const hold = parsed as { date: string; zoneId: string }
    if (id !== casaHoldDocumentId(hold.date, hold.zoneId)) throw new CasaDataError("invalid-id")
  }
  if (name === "reservationDays") {
    const day = parsed as { date: string }
    if (id !== day.date) throw new CasaDataError("invalid-id")
  }
  await casaDocumentRef(name, id).set(parsed)
  return casaDocumentPath(name, id)
}

export { casaDocumentRef, readCasaDocument, writeCasaFixture }
