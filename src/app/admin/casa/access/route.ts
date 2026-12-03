import { isCasaPermission } from "@/lib/casa/permissions"
import { assertCasaAccess } from "@/lib/casa/membership"
import { resolveCasaMembership } from "@/server/casa/authorization/service"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaClosed, casaFailed, casaJson } from "@/server/casa/authorization/http"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const permission = new URL(request.url).searchParams.get("permission") ?? ""
    if (!isCasaPermission(permission)) return casaJson({ ok: false }, 400)
    const membership = identity.globalOwner ? null : await resolveCasaMembership(identity.uid)
    assertCasaAccess(identity, permission, membership)
    return casaJson({ ok: true })
  } catch (error) {
    return casaFailed(error)
  }
}
