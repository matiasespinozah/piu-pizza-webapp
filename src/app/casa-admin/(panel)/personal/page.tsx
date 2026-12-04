import type { Metadata } from "next"

import { CasaStaffBoard } from "@/components/features/casa/admin/casa-staff"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Personal" }

export default async function CasaPersonalPage() {
  await requireCasaSection("personal")
  return <CasaStaffBoard />
}
