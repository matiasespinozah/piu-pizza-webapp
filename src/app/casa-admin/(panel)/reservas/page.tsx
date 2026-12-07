import type { Metadata } from "next"

import { CasaReservasBoard, type Query } from "@/components/features/casa/admin/casa-reservas-board"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { loadCasaFloorDesk, loadCasaReservationsDesk } from "@/server/casa/admin/panel-data"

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
  const [reservations, floor] = identity
    ? await Promise.all([loadCasaReservationsDesk(identity), loadCasaFloorDesk(identity).catch(() => null)])
    : [{ items: [], nextCursor: null }, null]
  return (
    <CasaReservasBoard
      today={santiagoParts(new Date()).iso}
      query={query}
      initialItems={reservations.items ?? []}
      initialNextCursor={reservations.nextCursor ?? null}
      initialGraph={floor?.graph ?? null}
      initialPartyCap={floor?.floor?.rules?.maxParty?.salon ?? null}
      initialReady={Boolean(identity)}
      showHistoricalBackup={Boolean(identity?.globalOwner)}
    />
  )
}