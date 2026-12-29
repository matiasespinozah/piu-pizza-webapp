import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

import { Heading, Text } from "@/components/ui/typography"
import { readCasaPanel, redirectAwayFromClosedCasaAdmin } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = {
  title: "Sin acceso",
  robots: { index: false, follow: false },
}

export default async function CasaSinAccesoPage() {
  const panel = await readCasaPanel()
  if (panel.state === "closed") await redirectAwayFromClosedCasaAdmin()
  if (panel.state === "anonymous") redirect("/casa-admin/login")
  if (panel.state === "ready") redirect("/casa-admin")

  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-background px-4 py-8">
      <section className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-olive-line bg-surface-raised p-4">
        <Heading as="h1" size="h3">
          Sin acceso a Casa
        </Heading>
        <Text tone="muted">La sesión es válida, pero esta cuenta no tiene una membresía activa de Casa PIÙ. El panel de Restaurant no cambia.</Text>
        <Link href="/casa-admin/login" className="inline-flex h-11 items-center text-sm font-semibold text-olive">
          Volver al ingreso
        </Link>
      </section>
    </main>
  )
}
