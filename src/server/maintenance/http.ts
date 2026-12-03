import "server-only"

import { maintenanceApiBlocked } from "@/server/maintenance/access"

async function blockUnlessMaintenanceOwner(request: Request) {
  return maintenanceApiBlocked(request)
}

export { blockUnlessMaintenanceOwner }