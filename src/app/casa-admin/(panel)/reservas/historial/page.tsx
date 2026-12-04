import type { Metadata } from "next"

import { CasaReservationHistorial } from "@/components/features/casa/admin/casa-reservation-historial"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Historial de reservas" }

export default async function CasaReservationHistoryPage() {
  await requireCasaSection("reservas")
  return <CasaReservationHistorial />
}