import { casaPublicClosedResponse } from "@/lib/casa/public-http"
import { casaReservationStatusEnabled } from "@/lib/casa/reservations/writes"
import { cancelNoStore, postCasaReservationCancel } from "@/server/casa/reservations/parity-cancel-request"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaPublicClosedResponse()
  if (closed) return closed
  if (!casaReservationStatusEnabled()) {
    return Response.json({ ok: false, message: "El seguimiento no está disponible." }, { status: 503, headers: cancelNoStore })
  }
  return postCasaReservationCancel(request)
}
