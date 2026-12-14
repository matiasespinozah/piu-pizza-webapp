import { isCatalogPhotoUrl } from "@/lib/catalog/photos"

/** Ilustración oficial cuando un producto no tiene fotografía. */
const PRODUCT_PLACEHOLDER_SRC = "/not_image.png"

function isRemoteProductImageSrc(value: string) {
  return value.startsWith("//") || /^https?:\/\//i.test(value)
}

/** Misma Storage que Restaurant, carpeta `casa-products/`. Sin importar el módulo de Casa. */
function isCasaProductPhotoSrc(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  const hosted = url.protocol === "https:" && url.hostname === "firebasestorage.googleapis.com"
  const emulator =
    url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost") &&
    url.port === "9199"
  if (!hosted && !emulator) return false
  return decodeURIComponent(url.pathname).includes("/casa-products/")
}

/**
 * Acepta una ruta local (`/…`) o una foto ya subida a Storage.
 * El resto usa la ilustración. No se inventan fotografías.
 */
function isUsableProductImageSrc(src: string | null | undefined): src is string {
  if (typeof src !== "string") return false
  const value = src.trim()
  if (!value) return false
  if (isCatalogPhotoUrl(value) || isCasaProductPhotoSrc(value)) return true
  if (isRemoteProductImageSrc(value)) return false
  return value.startsWith("/")
}

function resolveProductImageSrc(src: string | null | undefined, placeholderSrc: string = PRODUCT_PLACEHOLDER_SRC) {
  if (!isUsableProductImageSrc(src)) return placeholderSrc
  return src.trim()
}

function isProductPlaceholderSrc(src: string, placeholderSrc: string = PRODUCT_PLACEHOLDER_SRC) {
  return src.trim() === placeholderSrc
}

export {
  PRODUCT_PLACEHOLDER_SRC,
  isProductPlaceholderSrc,
  isUsableProductImageSrc,
  resolveProductImageSrc,
}
