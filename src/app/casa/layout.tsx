import type { ReactNode } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"

import { casaPreviewEnabled, casaPublicSiteEnabled } from "@/lib/casa/preview"
import { maintenanceOwnerSession } from "@/server/maintenance/access"

import "./casa.css"

export const instant = false

const casaPublic = casaPublicSiteEnabled()

export const metadata: Metadata = casaPublic
  ? {
      title: { default: "Casa PIÙ", template: "%s · Casa PIÙ" },
      description: "Pizzas, cafetería y una terraza para compartir en Casa PIÙ.",
      alternates: { canonical: "/casa" },
      robots: { index: true, follow: true },
      openGraph: {
        url: "/casa",
        title: "Casa PIÙ",
        description: "Pizzas, cafetería y una terraza para compartir.",
        locale: "es_CL",
        type: "website",
      },
    }
  : {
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
