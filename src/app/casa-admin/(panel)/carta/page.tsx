import type { Metadata } from "next"

import { CasaCatalogBoard } from "@/components/features/casa/admin/casa-catalog"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Carta" }

export default async function CasaCartaPage() {
  await requireCasaSection("carta")
  return <CasaCatalogBoard />
}
