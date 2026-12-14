import "server-only"

import { randomUUID } from "node:crypto"

import { getStorage } from "firebase-admin/storage"
import type { Transaction } from "firebase-admin/firestore"

import { isCasaCatalogPhotoUrl, casaPhotosToDelete } from "@/lib/casa/catalog/photos"
import { parseCasaCatalogProduct } from "@/lib/casa/catalog"
import { CasaDataError } from "@/lib/casa/errors"
import { requireDocumentId } from "@/lib/casa/ids"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { authorizeCasaWrite } from "@/server/casa/authorization/service"
import { casaDocumentRef } from "@/server/casa/store"
import { CatalogImageError, prepareProductImage } from "@/server/catalog/images"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"
import { readCasaCatalogSourcesTx, writeCasaPublicCatalogFromSources } from "@/server/casa/catalog/service"

type PhotoBucket = ReturnType<ReturnType<typeof getStorage>["bucket"]>

function photoUrl(bucketName: string, path: string, token: string) {
  const encoded = encodeURIComponent(path)
  const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST
  if (emulator) return `http://${emulator}/v0/b/${bucketName}/o/${encoded}?alt=media&token=${token}`
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encoded}?alt=media&token=${token}`
}

async function storeCasaPhotoFile(bucket: PhotoBucket, bucketName: string, path: string, bytes: Buffer) {
  const token = randomUUID()
  await bucket.file(path).save(bytes, {
    contentType: "image/webp",
    metadata: {
      cacheControl: "public, max-age=31536000, immutable",
      metadata: { firebaseStorageDownloadTokens: token },
    },
  })
  return photoUrl(bucketName, path, token)
}

async function deleteStoredCasaPhotos(productId: string, keep?: string | readonly string[]) {
  const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
  if (!bucketName) return
  const bucket = getStorage(getAdminApp()).bucket(bucketName)
  const [files] = await bucket.getFiles({ prefix: `casa-products/${productId}/` })
  const stale = new Set(casaPhotosToDelete(files.map((file) => file.name), productId, keep))
  await Promise.all(files.filter((file) => stale.has(file.name)).map((file) => file.delete().catch(() => undefined)))
}

async function replaceCasaProductPhoto(actor: unknown, id: string, file: Buffer) {
  assertCasaDataTarget()
  const productId = requireDocumentId(id)
  const ref = casaDocumentRef("products", productId)
  const current = await ref.get()
  if (!current.exists) throw new CasaDataError("invalid-document")

  let prepared: { bytes: Buffer; hash: string }
  try {
    prepared = await prepareProductImage(file)
  } catch (error) {
    if (error instanceof CatalogImageError) throw new CasaDataError("invalid-document", error.message)
    throw error
  }

  const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
  if (!bucketName) throw new CasaDataError("unconfigured", "Storage no está configurado en este entorno.")

  const path = `casa-products/${productId}/${prepared.hash}.webp`
  const bucket = getStorage(getAdminApp()).bucket(bucketName)
  const imageUrl = await storeCasaPhotoFile(bucket, bucketName, path, prepared.bytes)
  if (!isCasaCatalogPhotoUrl(imageUrl)) {
    await bucket.file(path).delete().catch(() => undefined)
    throw new CasaDataError("invalid-document", "No se pudo publicar la foto.")
  }

  const stamp = new Date().toISOString()
  await getDb().runTransaction(async (tx: Transaction) => {
    await authorizeCasaWrite(actor, "products.update", tx)
    const sources = await readCasaCatalogSourcesTx(tx)
    const current = sources.products.find((item) => item.id === productId)
    if (!current) throw new CasaDataError("invalid-document")
    const next = parseCasaCatalogProduct({ ...current.data, imageUrl, updatedAt: stamp })
    tx.set(ref, next)
    current.data = next
    writeCasaPublicCatalogFromSources(tx, sources)
  })

  const fresh = await ref.get()
  if (fresh.get("imageUrl") === imageUrl) await deleteStoredCasaPhotos(productId, [path])
  return { imageUrl }
}

function casaCatalogPhotosReady() {
  return Boolean(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET)
}

export { casaCatalogPhotosReady, deleteStoredCasaPhotos, replaceCasaProductPhoto }