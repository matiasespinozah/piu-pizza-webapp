import type { Metadata } from "next"

import { MaintenanceSiteControl } from "@/components/features/admin/maintenance-site-control"
import { CasaSettingsBoard } from "@/components/features/casa/admin/casa-settings-board"
import { maintenanceHostingArmed } from "@/lib/maintenance/config"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readMaintenanceSettings } from "@/server/maintenance/settings"

export const instant = false

export const metadata: Metadata = { title: "Configuración", robots: { index: false, follow: false } }

export default async function CasaConfiguracionPage() {
  await requireCasaSection("configuracion")
  const maintenance = await readMaintenanceSettings()
  return (
    <div className="grid gap-4">
      <MaintenanceSiteControl armed={maintenanceHostingArmed()} snapshot={maintenance} />
      <CasaSettingsBoard />
    </div>
  )
}
