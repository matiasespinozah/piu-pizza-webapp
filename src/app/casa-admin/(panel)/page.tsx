import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AlertCircle, CalendarCheck, Clock, Users } from "lucide-react"

import { AdminDashboard, alertItems, type Metric } from "@/components/features/admin/admin-dashboard"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { webQuotaRows } from "@/lib/reservations/web-quota"
import { casaReservationSummary } from "@/lib/casa/admin/summary"
import { casaToListItem } from "@/lib/casa/admin/reservation-list"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaPanel } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import type { CasaGraph } from "@/components/features/casa/admin/casa-desk-client"
import { loadCasaHomeDesk, loadCasaHomeQuota } from "@/server/casa/admin/panel-data"

export const instant = false

export const metadata: Metadata = { title: "Inicio" }

const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const

function dayClosed(graph: CasaGraph | null | undefined, iso: string) {
  if (!graph?.settings) return false
  const weekday = days[new Date(`${iso}T12:00:00`).getDay()] ?? "mon"
  const weekDay = graph.settings.week?.[weekday]
  if (weekDay?.closed) return true
  return (graph.exceptions ?? []).some((item) => item.data.date === iso && item.data.kind === "closed")
}

export default async function CasaAdminHomePage() {
  const panel = await requireCasaPanel()
  if (panel.serviceOnly) redirect("/casa-admin/atencion")
  const identity = await readCasaSession()
  const today = santiagoParts(new Date()).iso
  const measure = panel.permissions.includes("metrics.read")
  const parityReservations = casaReservationWritesEnabled()
  const [home, quota] = identity
    ? await Promise.all([loadCasaHomeDesk(identity), parityReservations ? loadCasaHomeQuota(identity, today) : Promise.resolve({ floor: null, demand: null })])
    : [{ items: [], nextCursor: null }, { floor: null, demand: null }]
  const items = home.items ?? []
  const floor = quota.floor
  const summary = casaReservationSummary(items, today)
  const ready = Boolean(identity)
  const metrics: Metric[] = [
    { title: "Reservas de hoy", value: ready ? summary.confirmedToday : null, icon: CalendarCheck, href: "/casa-admin/reservas?view=today" },
    { title: "Solicitudes pendientes", value: ready ? summary.pending : null, icon: Clock, href: "/casa-admin/reservas?view=pending" },
    { title: "Reservas confirmadas", value: ready ? summary.upcoming : null, icon: Users, href: "/casa-admin/reservas?view=upcoming" },
    { title: "Requieren atención", value: ready ? summary.attention : null, icon: AlertCircle, href: "/casa-admin/reservas?view=attention" },
  ]
  const rows =
    floor && !floor.day.closed
      ? webQuotaRows({
          date: today,
          week: floor.rules.week,
          serviceMinutes: floor.rules.serviceMinutes,
          web: { salon: floor.rules.sectors.salon.web, terrace: 0 },
          bookings: floor.bookings,
          visits: quota.demand?.visits,
          visit: floor.day,
        })
      : null
  const closed = floor ? floor.day.closed : dayClosed(null, today)
  const alerts =
    ready && floor
      ? alertItems({
          paused: floor.rules.receptionPaused,
          closed: floor.day.closed,
          full: floor.day.full,
          pending: summary.pending,
        })
      : ready
        ? alertItems({ paused: false, closed, full: false, pending: summary.pending })
        : []
  const upcoming = items
    .filter((item) => item.status === "confirmed" && item.date >= today)
    .slice(0, 3)
    .map(casaToListItem)

  return (
    <AdminDashboard
      today={today}
      ready={ready}
      metrics={metrics}
      upcoming={upcoming}
      alerts={alerts}
      rows={rows}
      closed={closed}
      measure={measure}
      root="/casa-admin"
    />
  )
}