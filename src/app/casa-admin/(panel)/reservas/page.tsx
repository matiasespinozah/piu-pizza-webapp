import type { Metadata } from "next"

import { CasaReservasBoard, type Query } from "@/components/features/casa/admin/casa-reservas-board"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { loadCasaFloorDesk, loadCasaReceptionFloor, loadCasaReservationsDesk } from "@/server/casa/admin/panel-data"

export const instant = false

export const metadata: Metadata = { title: "Reservas", robots: { index: false, follow: false } }

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined
}

export default async function CasaReservasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCasaSection("reservas")
  const identity = await readCasaSession()
  const params = await searchParams
  const query: Query = {
    view: one(params.view),
    date: one(params.date),
    status: one(params.status),
    zone: one(params.zone),
    q: one(params.q),
    month: one(params.month),
    id: one(params.id),
    serviceDate: one(params.serviceDate),
  }
  const today = santiagoParts(new Date()).iso
  const serviceDate = query.serviceDate && /^\d{4}-\d{2}-\d{2}$/.test(query.serviceDate) ? query.serviceDate : today
  const parityReservations = casaReservationWritesEnabled()
  const [reservations, floor, receptionFloor] = identity
    ? await Promise.all([
        loadCasaReservationsDesk(identity),
        loadCasaFloorDesk(identity, serviceDate).catch(() => null),
        parityReservations ? loadCasaReceptionFloor(identity, serviceDate) : Promise.resolve(null),
      ])
    : [{ items: [], nextCursor: null }, null, null]
  const initialReception =
    receptionFloor && receptionFloor.rules
      ? {
          rules: receptionFloor.rules,
          day: receptionFloor.day,
          confirmedCount: receptionFloor.confirmedCount,
          date: serviceDate,
        }
      : null
  return (
    <CasaReservasBoard
      today={today}
      query={query}
      initialItems={reservations.items ?? []}
      initialNextCursor={reservations.nextCursor ?? null}
      initialGraph={floor?.graph ?? null}
      initialPartyCap={floor?.floor?.rules?.maxParty?.salon ?? null}
      initialReception={initialReception}
      parityReservations={parityReservations}
      initialReady={Boolean(identity)}
      showHistoricalBackup={Boolean(identity?.globalOwner)}
    />
  )
}