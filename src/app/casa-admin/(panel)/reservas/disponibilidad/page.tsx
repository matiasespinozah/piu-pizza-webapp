import type { Metadata } from "next"
import Link from "next/link"

import { AvailabilityRefresh } from "@/components/features/admin/availability-refresh"
import { QuotaGridGeneral, QuotaLegend } from "@/components/features/admin/quota-board"
import { Button } from "@/components/ui/button"
import { Heading } from "@/components/ui/typography"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import { webQuotaRows } from "@/lib/reservations/web-quota"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { readCasaDayDemand, readCasaFloor } from "@/server/casa/operations/restaurant-rules"

export const instant = false

export const metadata: Metadata = { title: "Disponibilidad", robots: { index: false, follow: false } }

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined
}

export default async function CasaDisponibilidadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCasaSection("disponibilidad")
  const params = await searchParams
  const requested = one(params.date) ?? ""
  const date = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : todayIsoInSantiago()
  const identity = await readCasaSession()
  let floor = null as Awaited<ReturnType<typeof readCasaFloor>> | null
  let demand = null as Awaited<ReturnType<typeof readCasaDayDemand>> | null
  if (casaReservationWritesEnabled() && identity) {
    const session = await casaParityStaffSession(identity)
    floor = await readCasaFloor(session, date).catch(() => null)
    demand = floor ? await readCasaDayDemand(session, date).catch(() => null) : null
  }
  const rows = floor
    ? webQuotaRows({
        date,
        week: floor.rules.week,
        serviceMinutes: floor.rules.serviceMinutes,
        web: { salon: floor.rules.sectors.salon.web, terrace: 0 },
        bookings: floor.bookings,
        visits: demand?.visits,
        visit: floor.day,
      })
    : null

  return (
    <div className="mx-auto flex w-full max-w-[76rem] min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Heading as="h1" size="h3">
            Disponibilidad de reservas
          </Heading>
          <p className="text-sm text-olive-muted">
            Cada media hora: cuántas personas siguen libres y cuántas llegan. Una reserva confirmada ocupa a su grupo durante la duración. Las pendientes se ven en las que llegan y ocupan lugar al confirmar. Se actualiza sola mientras esta página está abierta.
          </p>
        </div>
        <Link href="/casa-admin/reservas" className="inline-flex h-11 items-center self-start text-sm font-semibold text-terracotta sm:shrink-0">
          Reservas
        </Link>
      </header>

      <form method="get" className="admin-card grid min-w-0 grid-cols-1 gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-olive-muted">
          Fecha
          <input name="date" type="date" defaultValue={date} className="admin-control" />
        </label>
        <Button type="submit" className="h-11 self-end rounded-xl">
          Ver
        </Button>
      </form>

      {!floor ? (
        <p className="admin-card p-4 text-sm text-olive-strong">
          {casaReservationWritesEnabled() ? "La configuración del local no está conectada en este entorno." : "Activa PIU_CASA_RESERVATIONS_WRITES para ver la grilla de cupos."}
        </p>
      ) : floor.day.closed || rows === null ? (
        <p className="admin-card px-4 py-8 text-center text-sm text-olive-muted">
          {floor.day.closed ? "Ese día está cerrado para reservas en línea." : "Falta el horario o la duración de una reserva para armar la grilla."}
        </p>
      ) : rows.length === 0 ? (
        <p className="admin-card px-4 py-8 text-center text-sm text-olive-muted">Ese día no tiene franjas de reserva.</p>
      ) : (
        <section className="admin-card min-w-0 p-3 sm:p-4">
          <p className="mb-3 rounded-2xl bg-cream px-3 py-2">
            <span className="block text-xs text-olive-muted">Capacidad general</span>
            <span className="font-heading text-xl font-extrabold text-olive">{floor.rules.sectors.salon.web}</span>
            <span className="block text-xs text-olive-muted">personas en el local</span>
          </p>
          {floor.day.full ? <p className="mb-3 text-sm font-semibold text-status-waiting">Día marcado completo. No entran solicitudes nuevas.</p> : null}
          {demand?.truncated ? (
            <p className="mb-3 text-sm font-semibold text-status-waiting">Hay más de 200 reservas ese día. El conteo de personas puede quedar corto.</p>
          ) : null}
          <AvailabilityRefresh />
          <QuotaGridGeneral rows={rows} />
          <div className="mt-4">
            <QuotaLegend />
          </div>
        </section>
      )}
    </div>
  )
}