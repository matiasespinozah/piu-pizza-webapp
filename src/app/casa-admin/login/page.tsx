import type { Metadata } from "next"
import type { ReactNode } from "react"
import Image from "next/image"
import Link from "next/link"
import { redirect } from "next/navigation"

import { CasaAdminLoginGateway } from "@/components/features/casa/admin/casa-admin-login-gateway"
import { CasaLoginForm } from "@/components/features/casa/admin/login-form"
import { Heading, Text } from "@/components/ui/typography"
import { readCasaPanel, redirectAwayFromClosedCasaAdmin } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = {
  title: "Panel de administración",
  description: "Acceso exclusivo para el equipo de PIÙ",
  robots: { index: false, follow: false },
}

type PageProps = { searchParams: Promise<{ invite?: string | string[] }> }

function inviteFromQuery(value: string | string[] | undefined) {
  if (typeof value === "string") return value.trim()
  if (Array.isArray(value)) return (value[0] ?? "").trim()
  return ""
}

function InviteLoginShell({ invite, children }: { invite: boolean; children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col bg-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="mb-[5%] h-[4.5rem] w-[9.9rem] overflow-hidden md:h-[6.3rem] md:w-[14.4rem]">
            <Image src="/logos/logopiu.png" alt="PIÙ" width={1254} height={1254} priority quality={90} sizes="256px" className="h-full w-full object-cover object-center" />
          </div>
          <Heading as="h1" size="h3">
            Panel de administración
          </Heading>
          <Text tone="muted">{invite ? "Invitación de Casa PIÙ" : "Acceso de Casa PIÙ"}</Text>
        </div>
        <section className="rounded-xl border border-olive-line bg-surface-raised p-4 shadow-lift sm:p-6">{children}</section>
        <Link href="/admin/login" className="self-start text-sm font-semibold text-olive-muted underline-offset-4 hover:text-foreground hover:underline">
          Ingreso del equipo Restaurant
        </Link>
      </div>
    </main>
  )
}

/** Ruta reservada para invitaciones de Casa; sin invitación el ingreso unificado vive en /admin/login. */
export default async function CasaAdminLoginPage({ searchParams }: PageProps) {
  const panel = await readCasaPanel()
  if (panel.state === "closed") await redirectAwayFromClosedCasaAdmin()
  if (panel.state === "ready") redirect("/casa-admin")

  const invite = inviteFromQuery((await searchParams).invite)
  if (invite) {
    return (
      <InviteLoginShell invite>
        <CasaLoginForm initialInviteToken={invite} />
      </InviteLoginShell>
    )
  }

  return (
    <InviteLoginShell invite={false}>
      <CasaAdminLoginGateway />
    </InviteLoginShell>
  )
}