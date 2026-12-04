import { listCasaNotices } from "@/server/casa/notifications/outbox"
import { casaClosed, casaFailed, casaJson } from "@/server/casa/authorization/http"
import { readCasaSession } from "@/server/casa/authorization/session"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const notices = await listCasaNotices(identity)
    return casaJson({
      ok: true,
      unread: 0,
      notices: notices.map((item) => ({
        id: item.id,
        type: item.kind,
        reservationId: "",
        title: item.title,
        body: "",
        at: item.at,
        unread: false,
      })),
    })
  } catch (error) {
    return casaFailed(error)
  }
}
