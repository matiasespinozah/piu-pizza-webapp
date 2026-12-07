import type { Metadata } from "next"

import { CasaServiceBoard } from "@/components/features/casa/admin/casa-service-board"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Atención" }

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined
}

export default async function CasaAtencionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCasaSection("atencion")
  const params = await searchParams
  const today = santiagoParts(new Date()).iso
  return <CasaServiceBoard today={today} selectedId={one(params.id)} parityReservations={casaReservationWritesEnabled()} />
}
