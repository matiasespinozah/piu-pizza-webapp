import { acceptCasaInvitation } from "@/server/casa/authorization/invitations"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaClosed, casaFailed, casaJson, casaTrusted } from "@/server/casa/authorization/http"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function GET() {
  const closed = casaClosed()
  if (closed) return closed
  return casaJson({ ok: false }, 405)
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
    const body = (await request.json().catch(() => null)) as { token?: unknown; uid?: unknown; role?: unknown } | null
    if (!body || typeof body.token !== "string") return casaJson({ ok: false }, 400)
    const membership = await acceptCasaInvitation(identity, body.token)
    return casaJson({ ok: true, template: membership?.template ?? null })
  } catch (error) {
    return casaFailed(error)
  }
}
