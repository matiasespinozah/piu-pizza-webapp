import type { Metadata } from "next"

import { CasaOps } from "@/components/features/casa/admin/casa-ops"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Configuración" }

export default async function CasaConfiguracionPage() {
  await requireCasaSection("configuracion")
  return <CasaOps mode="configuracion" today={santiagoParts(new Date()).iso} />
}