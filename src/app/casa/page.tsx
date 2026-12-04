import type { Metadata } from "next"

import { CasaHome } from "@/components/casa/casa-home"

import "../home.css"

export const metadata: Metadata = {
  title: "Casa PIÙ",
  robots: { index: false, follow: false },
}

export default function CasaPage() {
  return <CasaHome />
}
