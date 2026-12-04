import type { Metadata } from "next"

import { CasaSettingsBoard } from "@/components/features/casa/admin/casa-settings-board"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Configuración", robots: { index: false, follow: false } }

export default async function CasaConfiguracionPage() {
  await requireCasaSection("configuracion")
  return <CasaSettingsBoard />
}
