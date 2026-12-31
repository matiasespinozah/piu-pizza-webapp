import "server-only"

import { cache } from "react"
import { notFound, redirect } from "next/navigation"

import { CasaAccessError } from "@/lib/casa/access"
import { casaCanOpen, casaRoleLabel, casaSectionsFor, isCasaServiceOnly, type CasaAdminSection } from "@/lib/casa/admin-nav"
import { CasaDataError } from "@/lib/casa/errors"
import { getCasaEffectivePermissions } from "@/lib/casa/membership"
import { homeForRole } from "@/lib/auth/permissions"
import { assertCasaAuthTarget, casaAdminEnabled } from "@/lib/casa/target"
import { readStaffSession } from "@/server/auth/session"
import { readCasaSession } from "@/server/casa/authorization/session"

/**
 * El panel abre con `piu_casa_session`. La cookie de Casa se crea en route handlers de sesión, no al renderizar páginas.
 */
const readCasaPanel = cache(async () => {
  if (!casaAdminEnabled()) return { state: "closed" as const }
  try {
    assertCasaAuthTarget()
  } catch (error) {
    if (error instanceof CasaDataError) return { state: "closed" as const }
    throw error
  }

  let identity = null
  try {
    identity = await readCasaSession()
  } catch (error) {
    if (error instanceof CasaDataError) return { state: "closed" as const }
    if (!(error instanceof CasaAccessError)) throw error
  }
  if (!identity) return { state: "anonymous" as const }
  if (!identity.globalOwner) return { state: "denied" as const }

  const permissions = getCasaEffectivePermissions(identity, null)
  if (permissions.length === 0) return { state: "denied" as const }

  const staff = await readStaffSession()
  return {
    state: "ready" as const,
    email: identity.email,
    roleLabel: casaRoleLabel(true, null),
    permissions,
    serviceOnly: isCasaServiceOnly(permissions),
    sections: casaSectionsFor(permissions),
    restaurantAuthorized: identity.restaurantRole !== null,
    restaurantOpen: Boolean(staff && staff.uid === identity.uid),
  }
})

async function redirectAwayFromClosedCasaAdmin() {
  const staff = await readStaffSession()
  if (staff) redirect(homeForRole(staff.role))
  redirect("/admin/login")
}

async function requireCasaPanel() {
  const panel = await readCasaPanel()
  if (panel.state === "closed") {
    await redirectAwayFromClosedCasaAdmin()
    notFound()
  }
  if (panel.state === "anonymous") {
    const staff = await readStaffSession()
    if (staff?.role === "superadmin") redirect("/admin/casa/session/bootstrap")
    redirect("/admin/login")
  }
  if (panel.state === "denied") redirect("/casa-admin/sin-acceso")
  return panel
}

async function requireCasaSection(section: CasaAdminSection) {
  const panel = await requireCasaPanel()
  if (!casaCanOpen(section, panel.permissions)) redirect(panel.serviceOnly ? "/casa-admin/atencion" : "/casa-admin")
  return panel
}

export { readCasaPanel, redirectAwayFromClosedCasaAdmin, requireCasaPanel, requireCasaSection }
