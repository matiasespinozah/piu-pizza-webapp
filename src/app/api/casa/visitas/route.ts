import { NextResponse } from "next/server"

import { casaPreviewEnabled } from "@/lib/casa/preview"
import { readCasaVisitBeacon } from "@/lib/casa/metrics/visit"
import { isLikelyBot, sameSiteOrigin } from "@/lib/metrics/carta-visit"
import { recordCasaVisit } from "@/server/casa/metrics/visits"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

function done() {
  return new NextResponse(null, { status: 204, headers: noStore })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  try {
    if (!casaPreviewEnabled()) return done()
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
    if (!sameSiteOrigin(request.headers.get("origin"), host)) return done()
    if (isLikelyBot(request.headers.get("user-agent"))) return done()
    const raw = await request.text()
    if (raw.length > 120) return done()
    const visit = readCasaVisitBeacon(JSON.parse(raw) as unknown)
    if (!visit) return done()
    await recordCasaVisit(visit)
  } catch {
    // La página no depende de este conteo.
  }
  return done()
}