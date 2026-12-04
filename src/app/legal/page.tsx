import type { Metadata } from "next"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { LegalDocumentBody } from "@/components/features/legal/legal-document-body"
import { PublicSiteFooter } from "@/components/features/layout/public-site-footer"
import { SiteHeader } from "@/components/features/site-header"

export const metadata: Metadata = {
  title: "Condiciones de reserva y política de privacidad",
  description: "Condiciones generales de reserva y política de privacidad de PIÙ Pizza & Dolce.",
  robots: { index: true, follow: true },
}

function readLegalSource() {
  const path = join(process.cwd(), "src/content/legal-v2.md")
  return readFileSync(path, "utf8")
}

export default function LegalPage() {
  const source = readLegalSource()
  return (
    <div className="flex min-h-svh flex-col bg-cream">
      <SiteHeader />
      <LegalDocumentBody source={source} />
      <PublicSiteFooter />
    </div>
  )
}