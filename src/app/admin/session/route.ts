import { z } from "zod"
import { NextResponse } from "next/server"

import { requestIsTrusted } from "@/lib/auth/session-policy"
import { StaffAccessError } from "@/server/auth/authorization"
import { loginLandingForRole } from "@/lib/auth/permissions"
import { createStaffSession } from "@/server/auth/session"
import { clearTeamSessions } from "@/server/auth/team-sessions"
import { linkCasaSessionFromStaff } from "@/server/casa/authorization/session"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const tokenBody = z.object({ idToken: z.string().min(20).max(8192) }).strict()

function trusted(request: Request) {
  return requestIsTrusted({
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    requestedWith: request.headers.get("x-piu-requested-with"),
  })
}

function denied(status: number) {
  return NextResponse.json({ ok: false }, { status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  if (!trusted(request)) return denied(403)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return denied(400)
  }

  const parsed = tokenBody.safeParse(body)
  if (!parsed.success) return denied(400)

  try {
    const session = await createStaffSession(parsed.data.idToken)
    if (session.role === "superadmin") {
      try {
        await linkCasaSessionFromStaff()
      } catch {
        // Casa no disponible: Restaurant sigue abierto.
      }
    }
    return NextResponse.json(
      { ok: true, role: session.role, redirect: loginLandingForRole(session.role) },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch (error) {
    if (error instanceof StaffAccessError && error.code === "pending") {
      return NextResponse.json(
        { ok: false, pending: true, emailVerified: error.emailVerified === true },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      )
    }
    return denied(error instanceof StaffAccessError ? 403 : 401)
  }
}

export async function DELETE(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  if (!trusted(request)) return denied(403)
  await clearTeamSessions()
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
}
