import { listCasaNotices, markCasaNoticesRead } from "@/server/casa/notifications/outbox"
import { casaClosed, casaFailed, casaJson, casaTrusted } from "@/server/casa/authorization/http"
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
    const mapped = notices.map((item) => ({
      id: item.id,
      type: item.kind,
      reservationId: item.reservationId,
      title: item.title,
      body: item.body,
      at: item.at,
      unread: item.unread,
    }))
    return casaJson({
      ok: true,
      unread: mapped.filter((item) => item.unread).length,
      notices: mapped,
    })
  } catch (error) {
    return casaFailed(error)
  }
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const closed = casaClosed()
  if (closed) return closed
  if (!casaTrusted(request)) return casaJson({ ok: false }, 403)
  try {
    const identity = await readCasaSession()
    if (!identity) return casaJson({ ok: false }, 401)
    const body = (await request.json().catch(() => null)) as { ids?: unknown } | null
    const ids = Array.isArray(body?.ids) ? body.ids.filter((id): id is string => typeof id === "string") : []
    await markCasaNoticesRead(identity, ids)
    return casaJson({ ok: true })
  } catch (error) {
    return casaFailed(error)
  }
}