import { casaReservationStatusEnabled } from "@/lib/casa/reservations/writes"
import { postReservationStatus, statusNoStore } from "@/server/casa/reservations/parity-status-request"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  if (!casaReservationStatusEnabled()) {
    return Response.json({ ok: false, message: "El seguimiento no está disponible." }, { status: 503, headers: statusNoStore })
  }
  return postReservationStatus(request)
}