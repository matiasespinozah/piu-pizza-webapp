import { CasaDataError } from "@/lib/casa/errors"
import { casaCookieSecure, casaSessionCookieName } from "@/lib/casa/session-policy"
import { resolveCasaMembership } from "@/server/casa/authorization/service"
import { clearTeamSessions } from "@/server/auth/team-sessions"
import { createCasaSession } from "@/server/casa/authorization/session"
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
  const body = (await request.json().catch(() => null)) as { idToken?: unknown } | null
  if (!body || typeof body.idToken !== "string") return casaJson({ ok: false }, 400)
  try {
    const identity = await createCasaSession(body.idToken)
    const membership = identity.globalOwner ? null : await resolveCasaMembership(identity.uid)
    return casaJson({
      ok: true,
      casa: identity.globalOwner || membership?.status === "active",
      restaurant: identity.restaurantRole !== null,
      owner: identity.globalOwner,
    })
  } catch (error) {
    if (error instanceof CasaDataError && error.code === "production-blocked") return casaJson({ ok: false }, 404)
    return casaFailed(error)
  }
}

export async function DELETE(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  if (!casaTrusted(request)) return casaJson({ ok: false }, 403)
  await clearTeamSessions()
  const response = casaJson({ ok: true })
  response.cookies.set(casaSessionCookieName, "", {
    httpOnly: true,
    secure: casaCookieSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
  return response
}
