import type { Metadata } from "next"

import { CasaHome } from "@/components/casa/casa-home"
import { casaPublicSiteEnabled } from "@/lib/casa/preview"

import "../home.css"

const publicSite = casaPublicSiteEnabled()

export const metadata: Metadata = publicSite
  ? { robots: { index: true, follow: true } }
  : { title: "Casa PIÙ", robots: { index: false, follow: false } }

export default function CasaPage() {
  return <CasaHome />
}
