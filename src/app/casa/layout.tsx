import type { ReactNode } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { casaPreviewEnabled } from "@/lib/casa/preview"

import "./casa.css"

export const metadata: Metadata = {
  title: "Casa PIÙ",
  description: "Vista previa local de Casa PIÙ. El establecimiento no está publicado.",
  robots: { index: false, follow: false },
}

export default function CasaLayout({ children }: { children: ReactNode }) {
  if (!casaPreviewEnabled()) notFound()
  return children
}
