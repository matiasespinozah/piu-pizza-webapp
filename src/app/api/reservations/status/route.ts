import { connection } from "next/server"

import { reservationStatusEnabled } from "@/lib/reservations/writes"
import { postReservationStatus, statusNoStore } from "@/server/reservations/status-request"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  await connection()
  return Response.json({ enabled: reservationStatusEnabled() }, { headers: statusNoStore })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  return postReservationStatus(request)
}
