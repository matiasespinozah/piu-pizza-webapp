import type { ReactNode } from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { casaPublicSiteEnabled } from "@/lib/casa/preview"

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
      robots: { index: false, follow: false },
    }

export default function CasaLayout({ children }: { children: ReactNode }) {
  if (!casaPublicSiteEnabled()) redirect("/")
  return children
}
