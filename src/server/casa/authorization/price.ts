import "server-only"

import { CasaDataError } from "@/lib/casa/errors"
import { parseCasaCatalogProduct } from "@/lib/casa/catalog"
import { requireDocumentId } from "@/lib/casa/ids"
import { casaDocumentRef } from "@/server/casa/store"
import { runCasaAuthorized } from "@/server/casa/authorization/service"
import { readCasaCatalogSourcesTx, writeCasaPublicCatalogFromSources } from "@/server/casa/catalog/service"

/** Cambia el precio dentro de la misma transacción que comprueba la membresía. */
async function setCasaProductPrice(actor: unknown, productId: string, priceClp: number) {
  if (!Number.isInteger(priceClp) || priceClp < 0 || priceClp > 1_000_000) throw new CasaDataError("invalid-document")
  const id = requireDocumentId(productId)
  return runCasaAuthorized(actor, "products.price", async (_uid, tx) => {
    const sources = await readCasaCatalogSourcesTx(tx)
    const current = sources.products.find((item) => item.id === id)
    if (!current) throw new CasaDataError("invalid-document")
    const next = parseCasaCatalogProduct({ ...current.data, priceClp, updatedAt: new Date().toISOString() })
    tx.set(casaDocumentRef("products", id), next)
    current.data = next
    writeCasaPublicCatalogFromSources(tx, sources)
    return { productId: id, priceClp }
  })
}

export { setCasaProductPrice }
