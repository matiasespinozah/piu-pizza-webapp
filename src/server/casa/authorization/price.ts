import "server-only"

import { CasaDataError } from "@/lib/casa/errors"
import { parseCasaCatalogProduct } from "@/lib/casa/catalog"
import { requireDocumentId } from "@/lib/casa/ids"
import { casaDocumentRef } from "@/server/casa/store"
import { runCasaAuthorized } from "@/server/casa/authorization/service"

/** Cambia el precio dentro de la misma transacción que comprueba la membresía. */
async function setCasaProductPrice(actor: unknown, productId: string, priceClp: number) {
  if (!Number.isInteger(priceClp) || priceClp < 0 || priceClp > 1_000_000) throw new CasaDataError("invalid-document")
  const id = requireDocumentId(productId)
  return runCasaAuthorized(actor, "products.price", async (_uid, tx) => {
    const ref = casaDocumentRef("products", id)
    const snap = await tx.get(ref)
    if (!snap.exists) throw new CasaDataError("invalid-document")
    const current = parseCasaCatalogProduct(snap.data())
    const next = parseCasaCatalogProduct({ ...current, priceClp, updatedAt: new Date().toISOString() })
    tx.set(ref, next)
    return { productId: id, priceClp }
  })
}

export { setCasaProductPrice }
