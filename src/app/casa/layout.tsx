import type { ReactNode } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { casaProductionEnabled } from "@/lib/casa/target"
import { casaPreviewEnabled, casaPublicSiteEnabled } from "@/lib/casa/preview"
import { maintenanceOwnerSession } from "@/server/maintenance/access"
import { isMaintenanceActive } from "@/server/maintenance/settings"

import "./casa.css"

export const metadata: Metadata = {
  title: "Casa PIÙ",
  description: "Vista previa local de Casa PIÙ. El establecimiento no está publicado.",
  robots: { index: false, follow: false },
}

async function CasaOwnerGate({ children }: { children: ReactNode }) {
  if ((await isMaintenanceActive()) && (await maintenanceOwnerSession())) return children
  notFound()
}

export default function CasaLayout({ children }: { children: ReactNode }) {
  if (casaPreviewEnabled() || casaPublicSiteEnabled()) return children
  if (!casaProductionEnabled()) notFound()
  return (
    <Suspense fallback={null}>
      <CasaOwnerGate>{children}</CasaOwnerGate>
    </Suspense>
  )
}
