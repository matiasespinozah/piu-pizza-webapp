import type { Metadata } from "next"

import { CasaOps } from "@/components/features/casa/admin/casa-ops"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Atención" }

export default async function CasaAtencionPage() {
  await requireCasaSection("atencion")
  return <CasaOps mode="atencion" today={santiagoParts(new Date()).iso} />
}
