import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { CasaLoginForm } from "@/components/features/casa/admin/login-form"
import { Heading, Text } from "@/components/ui/typography"
import { readCasaPanel } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = {
  title: "Acceso de Casa PIÙ",
  robots: { index: false, follow: false },
}

export default async function CasaAdminLoginPage() {
  const panel = await readCasaPanel()
  if (panel.state === "closed") notFound()
  if (panel.state === "ready") redirect("/casa-admin")

  return (
    <main className="flex min-h-svh flex-col bg-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="mb-[5%] h-[4.5rem] w-[9.9rem] overflow-hidden md:h-[6.3rem] md:w-[14.4rem]">
            <Image src="/logos/logopiu.png" alt="PIÙ" width={1254} height={1254} priority quality={90} sizes="256px" className="h-full w-full object-cover object-center" />
          </div>
          <div className="flex flex-col gap-2">
            <Heading as="h1" size="h3">
              Casa PIÙ
            </Heading>
            <Text tone="muted">Acceso del equipo. No abre el panel de Restaurant.</Text>
          </div>
        </div>
        <section className="rounded-xl border border-olive-line bg-surface-raised p-4 shadow-lift sm:p-6">
          <CasaLoginForm />
        </section>
        <Link href="/casa" className="self-start text-sm font-semibold text-olive-muted underline-offset-4 hover:text-foreground hover:underline">
          Volver a Casa
        </Link>
      </div>
    </main>
  )
}
