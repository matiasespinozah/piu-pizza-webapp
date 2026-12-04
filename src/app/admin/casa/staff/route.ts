import { readCasaStaffBoard, runCasaStaff } from "@/server/casa/admin/staff"
import { casaClosed, casaFailed, casaJson, casaTrusted } from "@/server/casa/authorization/http"
import { readCasaSession } from "@/server/casa/authorization/session"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

function casaInviteLink(request: Request, token: string) {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ?? ""
  const host = forwarded || request.headers.get("host") || ""
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "http"
  if (!/^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(host) || (proto !== "https" && proto !== "http")) return null
  return `${proto}://${host}/casa-admin/login?invite=${encodeURIComponent(token)}`
}

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const board = await readCasaStaffBoard(identity)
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
  if (!casaTrusted(request)) return casaJson({ ok: false }, 403)
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return casaJson({ ok: false }, 400)
    const result = await runCasaStaff(identity, body)
    if (body.action === "invite" && result && typeof result === "object" && "token" in result && typeof result.token === "string") {
      const link = casaInviteLink(request, result.token)
      return casaJson({ ok: true, result: { ...result, link } })
    }
    return casaJson({ ok: true, result })
  } catch (error) {
    return casaFailed(error)
  }
}
