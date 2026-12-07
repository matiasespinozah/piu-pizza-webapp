import type { Metadata } from "next"

import { MaintenanceSiteControl } from "@/components/features/admin/maintenance-site-control"
import { RestaurantSettings } from "@/components/features/admin/tables/restaurant-settings"
import { CasaSettingsBoard } from "@/components/features/casa/admin/casa-settings-board"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { maintenanceHostingArmed } from "@/lib/maintenance/config"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { readCasaFloor } from "@/server/casa/operations/restaurant-rules"
import { readMaintenanceSettings } from "@/server/maintenance/settings"

export const instant = false

export const metadata: Metadata = { title: "Configuración", robots: { index: false, follow: false } }

export default async function CasaConfiguracionPage() {
  await requireCasaSection("configuracion")
  const maintenance = await readMaintenanceSettings()
  const identity = await readCasaSession()
  if (casaReservationWritesEnabled() && identity) {
    try {
      const session = await casaParityStaffSession(identity, "settings.policies")
      const floor = await readCasaFloor(session, todayIsoInSantiago())
      if (floor) {
        return (
          <div className="grid gap-4">
            {identity.globalOwner ? <MaintenanceSiteControl armed={maintenanceHostingArmed()} snapshot={maintenance} /> : null}
            <RestaurantSettings
              rules={floor.rules}
              confirmedCount={floor.confirmedCount}
              singleSector
              tablesTransport={{ apiPath: "/api/casa/admin/tables", headerName: casaRequestHeader, headerValue: casaRequestValue }}
              reservasHref="/casa-admin/reservas"
              personalHref="/casa-admin/personal"
            />
          </div>
        )
      }
    } catch {
      // Caída al panel legacy si el perfil no alcanza.
    }
  }
  return (
    <div className="grid gap-4">
      {identity?.globalOwner ? <MaintenanceSiteControl armed={maintenanceHostingArmed()} snapshot={maintenance} /> : null}
      <CasaSettingsBoard />
    </div>
  )
}