import type { Metadata } from "next"
import Image from "next/image"
import { connection } from "next/server"
import { redirect } from "next/navigation"

import { EstablishmentHub } from "@/components/features/admin/establishment-hub"
import { homeForRole } from "@/lib/auth/permissions"
import { readStaffSession } from "@/server/auth/session"

export const instant = false

export const metadata: Metadata = {
  title: "Elige establecimiento",
  description: "Selector de local para el propietario de PIÙ",
  robots: { index: false, follow: false },
}

type PageProps = { searchParams: Promise<{ casa?: string | string[] }> }

export default async function AdminEstablishmentsPage({ searchParams }: PageProps) {
  await connection()
  const session = await readStaffSession()
  if (!session) redirect("/admin/login")
  if (session.role !== "superadmin") redirect(homeForRole(session.role))

  const params = await searchParams
  const casaFlag = params.casa
  const casaUnavailable = casaFlag === "no" || (Array.isArray(casaFlag) && casaFlag.includes("no"))

  return (
    <main className="flex min-h-svh flex-col bg-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6">
        <div className="flex justify-center">
          <div className="h-[4.5rem] w-[9.9rem] overflow-hidden md:h-[6.3rem] md:w-[14.4rem]">
            <Image
              src="/logos/logopiu.png"
              alt="PIÙ"
              width={1254}
              height={1254}
              priority
              quality={90}
              sizes="256px"
              className="h-full w-full object-cover object-center"
            />
          </div>
        </div>
        <EstablishmentHub casaUnavailable={casaUnavailable} />
      </div>
    </main>
  )
}