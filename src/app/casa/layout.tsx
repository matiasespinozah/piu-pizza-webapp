import type { ReactNode } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"

import { casaPreviewEnabled, casaPublicSiteEnabled } from "@/lib/casa/preview"
import { maintenanceOwnerSession } from "@/server/maintenance/access"

import "./casa.css"

export const instant = false

export const metadata: Metadata = {
  title: "Casa PIÙ",
  description: "Vista previa local de Casa PIÙ. El establecimiento no está publicado.",
  robots: { index: false, follow: false },
}

export default async function CasaLayout({ children }: { children: ReactNode }) {
  if (casaPreviewEnabled() || casaPublicSiteEnabled()) return children
  await connection()
  if (!(await maintenanceOwnerSession())) notFound()
  return children
}
