import type { Metadata } from "next"

import { CasaDisponibilidadBoard } from "@/components/features/casa/admin/casa-disponibilidad-board"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { loadCasaFloorDesk, loadCasaReservationsDesk } from "@/server/casa/admin/panel-data"

export const instant = false

export const metadata: Metadata = { title: "Disponibilidad", robots: { index: false, follow: false } }

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined
}

export default async function CasaDisponibilidadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCasaSection("disponibilidad")
  const identity = await readCasaSession()
  const params = await searchParams
  const zone = one(params.zone) ?? "all"
  const [floor, reservations] = identity
    ? await Promise.all([loadCasaFloorDesk(identity), loadCasaReservationsDesk(identity).catch(() => null)])
    : [null, null]

  return (
    <CasaDisponibilidadBoard
      today={santiagoParts(new Date()).iso}
      date={one(params.date) ?? ""}
      zone={zone}
      initialGraph={floor?.operations?.graph ?? null}
      initialItems={reservations?.items ?? []}
    />
  )
}