import { NextResponse } from "next/server"

import { casaAdminEnabled } from "@/lib/casa/target"
import { authorizeNoticeCron } from "@/lib/reservations/notice-cron"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"
import { sweepCasaReservationMail } from "@/server/casa/notifications/mail"

const noStore = { "Cache-Control": "no-store" }

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  if (!casaAdminEnabled()) return NextResponse.json({ ok: false }, { status: 404, headers: noStore })
  if (!authorizeNoticeCron(request.headers.get("authorization"), process.env.PIU_CASA_RESERVATION_MAIL_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 404, headers: noStore })
  }
  try {
    const result = await sweepCasaReservationMail()
    return NextResponse.json({ ok: true, ...result }, { headers: noStore })
  } catch {
    return NextResponse.json({ ok: false }, { status: 404, headers: noStore })
  }
}