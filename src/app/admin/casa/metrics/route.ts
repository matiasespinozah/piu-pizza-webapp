import { readCasaMetrics } from "@/server/casa/admin/metrics"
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
    const metrics = await readCasaMetrics(identity)
    return casaJson({ ok: true, ...metrics })
  } catch (error) {
    return casaFailed(error)
  }
}
