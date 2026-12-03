import { createCasaInvitation, revokeCasaInvitation } from "@/server/casa/authorization/invitations"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaClosed, casaFailed, casaJson, casaTrusted } from "@/server/casa/authorization/http"
import { type CasaTemplate } from "@/lib/casa/permissions"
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
    const body = (await request.json().catch(() => null)) as {
      email?: unknown
      template?: unknown
      permissions?: unknown
      token?: unknown
      action?: unknown
    } | null
    if (!body) return casaJson({ ok: false }, 400)
    if (body.action === "revoke") {
      if (typeof body.token !== "string") return casaJson({ ok: false }, 400)
      await revokeCasaInvitation(identity, body.token)
      return casaJson({ ok: true })
    }
    if (typeof body.email !== "string" || typeof body.template !== "string") return casaJson({ ok: false }, 400)
    const permissions = Array.isArray(body.permissions) ? body.permissions.filter((item) => typeof item === "string") : []
    const created = await createCasaInvitation(identity, {
      email: body.email,
      template: body.template as CasaTemplate,
      permissions,
    })
    return casaJson({ ok: true, expiresAt: created.expiresAt, token: created.token })
  } catch (error) {
    return casaFailed(error)
  }
}
