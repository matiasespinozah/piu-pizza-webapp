import type { Metadata } from "next"

import { MaintenanceSiteControl } from "@/components/features/admin/maintenance-site-control"
import { RestaurantSettings } from "@/components/features/admin/tables/restaurant-settings"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { maintenanceHostingArmed } from "@/lib/maintenance/config"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import { Heading, Text } from "@/components/ui/typography"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { readCasaFloor } from "@/server/casa/operations/restaurant-rules"
import { readMaintenanceSettings } from "@/server/maintenance/settings"

export const instant = false

export const metadata: Metadata = { title: "Configuración", robots: { index: false, follow: false } }

async function parityFloorFor(identity: NonNullable<Awaited<ReturnType<typeof readCasaSession>>>) {
  try {
    const session = await casaParityStaffSession(identity, "settings.policies")
    return await readCasaFloor(session, todayIsoInSantiago())
  } catch {
    return null
  }
}

export default async function CasaConfiguracionPage() {
  await requireCasaSection("configuracion")
  const maintenance = await readMaintenanceSettings()
  const identity = await readCasaSession()
  const floor = casaReservationWritesEnabled() && identity ? await parityFloorFor(identity) : null
  if (floor && identity) {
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
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      {identity?.globalOwner ? <MaintenanceSiteControl armed={maintenanceHostingArmed()} snapshot={maintenance} /> : null}
      <Heading as="h1" size="h3">
        Configuración
      </Heading>
      <Text>Este proceso no está conectado a Firestore. Desde aquí no se cambian horarios ni cupos.</Text>
    </section>
  )
}