import "server-only"

import { isMaintenanceExemptApi } from "@/lib/maintenance/paths"
import type { StaffRole } from "@/lib/auth/roles"

function maintenanceAccessDenied(role: StaffRole | null | undefined, live: boolean, pathname: string) {
  if (!live) return false
  if (isMaintenanceExemptApi(pathname)) return false
  return role !== "superadmin"
}

export { maintenanceAccessDenied }