import { revalidatePath } from "next/cache"

import { readCasaCatalogBoard, runCasaCatalog } from "@/server/casa/admin/catalog"
import { casaClosed, casaFailed, casaJson, casaTrusted } from "@/server/casa/authorization/http"
import { readCasaSession } from "@/server/casa/authorization/session"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const board = await readCasaCatalogBoard(identity)
    return casaJson({ ok: true, ...board })
  } catch (error) {
    return casaFailed(error)
  }
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  if (!casaTrusted(request)) return casaJson({ ok: false, message: "No se pudo completar la operación." }, 403)
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return casaJson({ ok: false, message: "No pudimos leer la solicitud." }, 400)
    const result = await runCasaCatalog(identity, body)
    revalidatePath("/casa")
    revalidatePath("/casa/carta")
    if (result && typeof result === "object" && "id" in result) {
      return casaJson({ ok: true, id: result.id })
    }
    return casaJson({ ok: true, result })
  } catch (error) {
    return casaFailed(error)
  }
}
