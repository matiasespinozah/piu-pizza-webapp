import type { ReactNode } from "react"
import { redirect } from "next/navigation"

import { AdminFrame } from "@/components/features/admin/admin-frame"
import { ServiceFrame } from "@/components/features/service/service-frame"
import { roleLabel } from "@/lib/auth/permissions"
import type { StaffRole } from "@/lib/auth/roles"
import { assertCasaAuthTarget } from "@/lib/casa/target"
import { readStaffSession } from "@/server/auth/session"
import { resolveCasaMembership } from "@/server/casa/authorization/service"
import { readCasaSession } from "@/server/casa/authorization/session"

async function casaVenueFor(uid: string, role: StaffRole) {
  try {
    assertCasaAuthTarget()
    const identity = await readCasaSession()
    const membership = role === "superadmin" ? null : await resolveCasaMembership(uid)
    const authorized = role === "superadmin" || membership?.status === "active"
    if (!authorized) return null
    return identity?.uid === uid ? "/casa-admin" : "/casa-admin/login"
  } catch {
    return null
  }
}

// Sin shell estático: la cookie se lee antes de enviar HTML.
export const instant = false

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  const session = await readStaffSession()
  if (!session) redirect("/admin/login")

  if (session.role === "mesero") {
    return (
      <ServiceFrame who={session.displayName || session.email} email={session.email} roleLabel={roleLabel(session.role)}>
        {children}
      </ServiceFrame>
    )
  }

  const casaHref = await casaVenueFor(session.uid, session.role)
  return (
    <AdminFrame
      email={session.email}
      displayName={session.displayName}
      role={session.role}
      roleLabel={roleLabel(session.role)}
      casaHref={casaHref}
    >
      {children}
    </AdminFrame>
  )
}

export { casaVenueFor }
