import type { Metadata } from "next"

import { CasaOps } from "@/components/features/casa/admin/casa-ops"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Reservas" }

export default async function CasaReservasPage() {
  await requireCasaSection("reservas")
  return <CasaOps mode="reservas" today={santiagoParts(new Date()).iso} />
}
