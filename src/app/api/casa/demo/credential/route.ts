import { NextResponse } from "next/server"

import { casaPublicClosedResponse } from "@/lib/casa/public-http"
import { cookieOptions, credentialCookie, demoEnabled, freshCredential, isDemoCredential, readCookie } from "@/server/casa/reservations/demo-proxy"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaPublicClosedResponse()
  if (closed) return closed
  if (!demoEnabled()) return NextResponse.json({ error: "production-blocked" }, { status: 403, headers: noStore })
  let credential = readCookie(request.headers.get("cookie"), credentialCookie)
  if (!isDemoCredential(credential)) credential = freshCredential()
  const response = NextResponse.json({ ready: true }, { headers: noStore })
  response.cookies.set(credentialCookie, credential, cookieOptions())
  return response
}