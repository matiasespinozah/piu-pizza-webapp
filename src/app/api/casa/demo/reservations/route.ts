import { NextResponse } from "next/server"

import { casaPublicClosedResponse } from "@/lib/casa/public-http"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"
import {
  cookieOptions,
  credentialCookie,
  demoEnabled,
  freshCredential,
  isDemoCredential,
  isDemoToken,
  proxyReservation,
  readCookie,
  tokenCookie,
} from "@/server/casa/reservations/demo-proxy"

const noStore = { "Cache-Control": "no-store" }

function ensureCredential(request: Request) {
  let credential = readCookie(request.headers.get("cookie"), credentialCookie)
  if (!isDemoCredential(credential)) credential = freshCredential()
  return credential
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaPublicClosedResponse()
  if (closed) return closed
  if (!demoEnabled()) return NextResponse.json({ error: "production-blocked" }, { status: 403, headers: noStore })
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: "invalid-document" }, { status: 400, headers: noStore })
  const credential = ensureCredential(request)
  const { status, payload } = await proxyReservation(body, credential)
  const response = NextResponse.json(payload, { status, headers: noStore })
  response.cookies.set(credentialCookie, credential, cookieOptions())
  const token = typeof payload.token === "string" ? payload.token : ""
  if (status === 200 && isDemoToken(token)) {
    response.cookies.set(tokenCookie, token, cookieOptions())
    response.cookies.set(credentialCookie, "", { ...cookieOptions(), maxAge: 0 })
  }
  return response
}