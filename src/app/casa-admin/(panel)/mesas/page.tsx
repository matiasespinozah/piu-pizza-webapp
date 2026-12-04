import type { Metadata } from "next"

import { CasaOps } from "@/components/features/casa/admin/casa-ops"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Mesas" }

export default async function CasaMesasPage() {
  await requireCasaSection("mesas")
  return <CasaOps mode="mesas" today={santiagoParts(new Date()).iso} />
}
