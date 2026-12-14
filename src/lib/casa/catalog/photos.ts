/** Foto de producto Casa en Storage bajo `casa-products/`. */
function isCasaCatalogPhotoUrl(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }

  const hosted =
    url.protocol === "https:" &&
    (url.hostname === "firebasestorage.googleapis.com" ||
      url.hostname === "firebasestorage.app" ||
      url.hostname === "storage.googleapis.com" ||
      url.hostname.endsWith(".firebasestorage.app") ||
      url.hostname.endsWith(".storage.googleapis.com"))
  const emulator =
    url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost") &&
    url.port === "9199"
  if (!hosted && !emulator) return false

  const path = decodeURIComponent(url.pathname)
  return path.includes("/casa-products/")
}

function casaPhotosToDelete(names: readonly string[], productId: string, keep?: string | readonly string[]) {
  if (!productId || productId.includes("/") || productId.includes("..")) return []
  const prefix = `casa-products/${productId}/`
  const kept = new Set(typeof keep === "string" ? [keep] : (keep ?? []))
  if ([...kept].some((name) => !name.startsWith(prefix))) return []
  return names.filter((name) => name.startsWith(prefix) && !kept.has(name))
}

export { casaPhotosToDelete, isCasaCatalogPhotoUrl }