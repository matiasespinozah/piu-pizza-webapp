import { postReservationCancel } from "@/server/reservations/cancel-request"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  return postReservationCancel(request)
}
