import { NextResponse } from "next/server"

import { casaPublicClosedResponse } from "@/lib/casa/public-http"
import { demoEnabled, proxyAvailability } from "@/server/casa/reservations/demo-proxy"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaPublicClosedResponse()
  if (closed) return closed
  if (!demoEnabled()) return NextResponse.json({ error: "production-blocked" }, { status: 403, headers: noStore })
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: "invalid-document" }, { status: 400, headers: noStore })
  const { status, payload } = await proxyAvailability(body)
  return NextResponse.json(payload, { status, headers: noStore })
}