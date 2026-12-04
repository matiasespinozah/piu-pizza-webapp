import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

type PhotoResult = { ok: true; imageUrl?: string } | { ok: false; message: string }

async function postCasaCatalogPhoto(productId: string, file: File): Promise<PhotoResult> {
  const body = new FormData()
  body.set("productId", productId)
  body.set("file", file)
  try {
    const response = await fetch("/admin/casa/catalog/image", {
      method: "POST",
      headers: { [casaRequestHeader]: casaRequestValue },
      body,
    })
    const payload = (await response.json().catch(() => null)) as { message?: string; imageUrl?: string } | null
    if (!response.ok) return { ok: false, message: payload?.message || "No se pudo guardar la foto." }
    return { ok: true, imageUrl: payload?.imageUrl }
  } catch {
    return { ok: false, message: "No se pudo guardar la foto. Revisa la conexión." }
  }
}

export { postCasaCatalogPhoto }
export type { PhotoResult }