import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { isMaintenanceExemptPath } from "@/lib/maintenance/paths"
import { isMaintenanceActive } from "@/server/maintenance/settings"
import { maintenanceAllowsOwner } from "@/server/maintenance/access"

async function SiteAccess({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? "/"
  if (isMaintenanceExemptPath(pathname)) return children
  if (!(await isMaintenanceActive())) return children
  if (await maintenanceAllowsOwner()) return children
  redirect("/mantenimiento")
}

export { SiteAccess }