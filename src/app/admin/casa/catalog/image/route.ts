import { NextResponse } from "next/server"

import { CasaDataError } from "@/lib/casa/errors"
import { casaTrusted } from "@/server/casa/authorization/http"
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
  if (!casaTrusted(request)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore })
  const identity = await readCasaSession()
  if (!identity) return NextResponse.json({ ok: false }, { status: 401, headers: noStore })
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
    return NextResponse.json({ ok: true, ...saved }, { headers: noStore })
  } catch (error) {
    if (error instanceof CasaDataError) return NextResponse.json({ ok: false, message: "No se pudo guardar la foto." }, { status: 409, headers: noStore })
    return NextResponse.json({ ok: false, message: "No se pudo guardar la foto." }, { status: 500, headers: noStore })
  }
}