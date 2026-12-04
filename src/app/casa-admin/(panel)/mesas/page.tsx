import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Mesas" }

export default async function CasaMesasPage() {
  const panel = await requireCasaSection("mesas")
  redirect(panel.sections.some((item) => item.section === "configuracion") ? "/casa-admin/configuracion" : "/casa-admin/reservas")
}
