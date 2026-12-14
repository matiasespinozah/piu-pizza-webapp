import { revalidatePath } from "next/cache"
import { NextResponse } from "next/server"

import { CasaAccessError } from "@/lib/casa/access"
import { CasaDataError } from "@/lib/casa/errors"
import { casaClosed, casaFailed, casaJson, casaTrusted } from "@/server/casa/authorization/http"
import { readCasaSession } from "@/server/casa/authorization/session"
import { maxUploadBytes } from "@/server/catalog/images"
import { replaceCasaProductPhoto } from "@/server/casa/catalog/photos"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "private, no-store" }
const maxBodyBytes = maxUploadBytes + 64 * 1024

function tooLarge() {
  return NextResponse.json({ ok: false, message: "La foto tiene que pesar menos de 8 MB." }, { status: 413, headers: noStore })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  if (!casaTrusted(request)) return casaJson({ ok: false, message: "No se pudo completar la operación." }, 403)
  const identity = await readCasaSession()
  if (!identity) return casaJson({ ok: false }, 401)
  const declared = Number(request.headers.get("content-length"))
  if (Number.isFinite(declared) && declared > maxBodyBytes) return tooLarge()
  const form = await request.formData().catch(() => null)
  const id = form?.get("productId")
  const file = form?.get("file")
  if (typeof id !== "string" || !(file instanceof File)) {
    return NextResponse.json({ ok: false, message: "Falta el producto o la foto." }, { status: 400, headers: noStore })
  }
  if (file.size > maxUploadBytes) return tooLarge()
  try {
    const saved = await replaceCasaProductPhoto(identity, id, Buffer.from(await file.arrayBuffer()))
    revalidatePath("/casa")
    revalidatePath("/casa/carta")
    return NextResponse.json({ ok: true, ...saved }, { headers: noStore })
  } catch (error) {
    if (error instanceof CasaDataError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: error.code === "unconfigured" ? 503 : 400, headers: noStore })
    }
    if (error instanceof CasaAccessError) {
      return NextResponse.json({ ok: false, message: "No autorizado." }, { status: 403, headers: noStore })
    }
    return casaFailed(error)
  }
}
