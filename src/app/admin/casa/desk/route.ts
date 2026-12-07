import { readCasaSession } from "@/server/casa/authorization/session"
import { ReservationError } from "@/lib/reservations/errors"
import { readCasaDesk, runCasaDesk } from "@/server/casa/admin/desk"
import { casaClosed, casaFailed, casaJson, casaTrusted } from "@/server/casa/authorization/http"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const url = new URL(request.url)
    const view = url.searchParams.get("view") ?? ""
    const data = await readCasaDesk(identity, view, url.searchParams.get("cursor"), url.searchParams.get("serviceDate"))
    return casaJson({ ok: true, ...data })
  } catch (error) {
    if (error instanceof ReservationError) {
      return casaJson({ ok: false, message: error.message, code: error.code }, error.status)
    }
    return casaFailed(error)
  }
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  if (!casaTrusted(request)) return casaJson({ ok: false }, 403)
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return casaJson({ ok: false }, 400)
    const result = await runCasaDesk(identity, body)
    if (result && typeof result === "object" && "token" in result) {
      const { token, ...safe } = result
      void token
      return casaJson({ ok: true, result: safe })
    }
    return casaJson({ ok: true, result: result ?? null })
  } catch (error) {
    if (error instanceof ReservationError) {
      return casaJson({ ok: false, message: error.message, code: error.code }, error.status)
    }
    return casaFailed(error)
  }
}
