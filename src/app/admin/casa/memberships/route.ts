import {
  grantCasaMembership,
  resolveCasaMembership,
  restoreCasaMembership,
  revokeCasaMembership,
  suspendCasaMembership,
  updateCasaMembership,
} from "@/server/casa/authorization/service"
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
      action?: unknown
      uid?: unknown
      template?: unknown
      permissions?: unknown
      expectedRevision?: unknown
    } | null
    if (!body || typeof body.uid !== "string" || typeof body.action !== "string") return casaJson({ ok: false }, 400)
    const permissions = Array.isArray(body.permissions) ? body.permissions.filter((item): item is string => typeof item === "string") : []
    const template = typeof body.template === "string" ? (body.template as CasaTemplate) : "lectura"
    const expectedRevision = typeof body.expectedRevision === "number" ? body.expectedRevision : 0
    if (body.action === "grant") {
      const saved = await grantCasaMembership(identity, { uid: body.uid, template, permissions })
      return casaJson({ ok: true, revision: saved?.revision ?? 0, status: saved?.status ?? null })
    }
    if (body.action === "permissions") {
      const saved = await updateCasaMembership(identity, { uid: body.uid, template, permissions, expectedRevision })
      return casaJson({ ok: true, revision: saved?.revision ?? 0 })
    }
    if (body.action === "suspend") {
      const saved = await suspendCasaMembership(identity, body.uid, expectedRevision)
      return casaJson({ ok: true, revision: saved?.revision ?? 0 })
    }
    if (body.action === "restore") {
      const saved = await restoreCasaMembership(identity, body.uid, expectedRevision)
      return casaJson({ ok: true, revision: saved?.revision ?? 0 })
    }
    if (body.action === "revoke") {
      const saved = await revokeCasaMembership(identity, body.uid, expectedRevision)
      return casaJson({ ok: true, revision: saved?.revision ?? 0 })
    }
    const current = await resolveCasaMembership(body.uid)
    if (!identity.globalOwner) return casaJson({ ok: false }, 403)
    return casaJson({ ok: true, status: current?.status ?? null, revision: current?.revision ?? 0 })
  } catch (error) {
    return casaFailed(error)
  }
}
