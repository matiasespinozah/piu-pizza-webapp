import { NextResponse } from "next/server"

import { casaPreviewEnabled } from "@/lib/casa/preview"
import { casaAdminEnabled } from "@/lib/casa/target"
import { authorizeNoticeCron } from "@/lib/reservations/notice-cron"
import { runCasaRemindersJob } from "@/server/casa/notifications/reminders"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

/** Misma autorización Bearer que el barrido horario de Restaurant; secreto distinto. */
export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  if (!casaAdminEnabled()) return NextResponse.json({ ok: false }, { status: 404, headers: noStore })
  if (!casaPreviewEnabled()) return NextResponse.json({ ok: false }, { status: 404, headers: noStore })
  if (!authorizeNoticeCron(request.headers.get("authorization"), process.env.PIU_CASA_NOTICES_CRON_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 404, headers: noStore })
  }
  const sent = await runCasaRemindersJob().catch(() => [])
  return NextResponse.json({ ok: true, sent }, { headers: noStore })
}