import { NextResponse } from "next/server"

import { casaPublicClosedResponse } from "@/lib/casa/public-http"
import { demoEnabled, isDemoToken, proxyStatus, readCookie, tokenCookie } from "@/server/casa/reservations/demo-proxy"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaPublicClosedResponse()
  if (closed) return closed
  if (!demoEnabled()) return NextResponse.json({ error: "production-blocked" }, { status: 403, headers: noStore })
  const fromCookie = readCookie(request.headers.get("cookie"), tokenCookie)
  const body = (await request.json().catch(() => ({}))) as { token?: unknown }
  const token = typeof body.token === "string" && isDemoToken(body.token) ? body.token : fromCookie
  if (!isDemoToken(token)) return NextResponse.json({ error: "invalid-document" }, { status: 401, headers: noStore })
  const { status, payload } = await proxyStatus(token)
  return NextResponse.json(payload, { status, headers: noStore })
}