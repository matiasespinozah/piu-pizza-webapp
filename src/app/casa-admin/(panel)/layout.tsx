import type { ReactNode } from "react"
import type { Metadata } from "next"

import { CasaAdminFrame, CasaServiceFrame } from "@/components/features/casa/admin/casa-admin-frame"
import { requireCasaPanel } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = {
  title: { default: "Inicio", template: "%s · Casa PIÙ" },
  robots: { index: false, follow: false },
}

export default async function CasaAdminLayout({ children }: { children: ReactNode }) {
  const panel = await requireCasaPanel()
  if (panel.serviceOnly) {
    return (
      <CasaServiceFrame email={panel.email} roleLabel={panel.roleLabel}>
        {children}
      </CasaServiceFrame>
    )
  }
  return (
    <CasaAdminFrame
      email={panel.email}
      roleLabel={panel.roleLabel}
      sections={panel.sections}
      restaurantAuthorized={panel.restaurantAuthorized}
      restaurantOpen={panel.restaurantOpen}
    >
      {children}
    </CasaAdminFrame>
  )
}
