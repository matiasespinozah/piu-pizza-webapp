import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { CasaDashboard } from "@/components/features/casa/admin/casa-dashboard"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaPanel } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Inicio" }

export default async function CasaAdminHomePage() {
  const panel = await requireCasaPanel()
  if (panel.serviceOnly) redirect("/casa-admin/atencion")
  return <CasaDashboard today={santiagoParts(new Date()).iso} measure={panel.permissions.includes("metrics.read")} />
}
