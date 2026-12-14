import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AlertCircle, CalendarCheck, Clock, Users } from "lucide-react"

import { AdminDashboard, alertItems, type Metric } from "@/components/features/admin/admin-dashboard"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { webQuotaRows } from "@/lib/reservations/web-quota"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import { requireCasaPanel } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { loadCasaHomeQuota } from "@/server/casa/admin/panel-data"
import { listReservationsForStaff, reservationSummary } from "@/server/casa/reservations/parity-service"

export const instant = false

export const metadata: Metadata = { title: "Inicio" }

export default async function CasaAdminHomePage() {
  const panel = await requireCasaPanel()
  if (panel.serviceOnly) redirect("/casa-admin/atencion")
  const identity = await readCasaSession()
  const today = todayIsoInSantiago()
  const measure = panel.permissions.includes("metrics.read")
  const parityReservations = casaReservationWritesEnabled()
  const session = identity ? await casaParityStaffSession(identity).catch(() => null) : null
  const [summaryResult, upcomingPage, quota] = session
    ? await Promise.all([
        reservationSummary(session),
        listReservationsForStaff(session, { view: "upcoming" }, { summary: false }),
        parityReservations ? loadCasaHomeQuota(identity, today) : Promise.resolve({ floor: null, demand: null }),
      ])
    : [{ ready: false as const, summary: null }, { ready: false as const, items: [], nextCursor: null, summary: null }, { floor: null, demand: null }]
  const floor = quota.floor
  const summary = summaryResult.summary
  const ready = summaryResult.ready
  const metrics: Metric[] = [
    { title: "Reservas de hoy", value: summary?.confirmedToday ?? null, icon: CalendarCheck, href: "/casa-admin/reservas?view=today" },
    { title: "Solicitudes pendientes", value: summary?.pending ?? null, icon: Clock, href: "/casa-admin/reservas?view=pending" },
    { title: "Reservas confirmadas", value: summary?.upcoming ?? null, icon: Users, href: "/casa-admin/reservas?view=upcoming" },
    { title: "Requieren atención", value: summary?.attention ?? null, icon: AlertCircle, href: "/casa-admin/reservas?view=attention" },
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
  const closed = floor?.day.closed ?? false
  const alerts = floor
    ? alertItems({
        paused: floor.rules.receptionPaused,
        closed: floor.day.closed,
        full: floor.day.full,
        pending: summary?.pending ?? null,
      })
    : summary?.pending
      ? alertItems({ paused: false, closed: false, full: false, pending: summary.pending })
      : []
  const upcoming = upcomingPage.ready ? upcomingPage.items.filter((item) => item.status === "confirmed").slice(0, 3) : []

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
      hideZone
      occupancyNote="Cupos web del local. No mide mesas físicas ocupadas."
    />
  )
}