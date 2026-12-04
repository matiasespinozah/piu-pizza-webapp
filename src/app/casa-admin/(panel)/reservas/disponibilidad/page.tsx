import type { Metadata } from "next"

import { CasaOps } from "@/components/features/casa/admin/casa-ops"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Disponibilidad" }

export default async function CasaDisponibilidadPage() {
  await requireCasaSection("disponibilidad")
  return <CasaOps mode="disponibilidad" today={santiagoParts(new Date()).iso} />
}
