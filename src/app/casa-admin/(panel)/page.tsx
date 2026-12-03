import type { Metadata } from "next"

import { CasaOps } from "@/components/features/casa/admin/casa-ops"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Inicio" }

export default async function CasaAdminHomePage() {
  await requireCasaSection("inicio")
  return <CasaOps mode="home" today={santiagoParts(new Date()).iso} />
}
