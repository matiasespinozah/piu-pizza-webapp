import { NextResponse } from "next/server"

import { authorizeNoticeCron } from "@/lib/reservations/notice-cron"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"
import { sweepCasaReservationMail } from "@/server/casa/notifications/mail"

const noStore = { "Cache-Control": "no-store" }

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  if (!authorizeNoticeCron(request.headers.get("authorization"), process.env.PIU_CASA_RESERVATION_MAIL_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 404, headers: noStore })
  }
  const result = await sweepCasaReservationMail()
  return NextResponse.json({ ok: true, ...result }, { headers: noStore })
}