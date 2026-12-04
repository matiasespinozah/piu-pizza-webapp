import "server-only"

import { cache } from "react"
import { notFound, redirect } from "next/navigation"

import { CasaAccessError } from "@/lib/casa/access"
import { casaCanOpen, casaRoleLabel, casaSectionsFor, isCasaServiceOnly, type CasaAdminSection } from "@/lib/casa/admin-nav"
import { CasaDataError } from "@/lib/casa/errors"
import { getCasaEffectivePermissions } from "@/lib/casa/membership"
import { assertCasaAuthTarget } from "@/lib/casa/target"
import { readStaffSession } from "@/server/auth/session"
import { resolveCasaMembership } from "@/server/casa/authorization/service"
import { readCasaSession } from "@/server/casa/authorization/session"

/**
 * El panel solo abre con `piu_casa_session` verificada.
 * `piu_session` se lee para el selector y no otorga permisos de Casa ni se reescribe.
 */
const readCasaPanel = cache(async () => {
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

  const membership = identity.globalOwner ? null : await resolveCasaMembership(identity.uid)
  const permissions = getCasaEffectivePermissions(identity, membership)
  const allowed = identity.globalOwner || membership?.status === "active"
  if (!allowed || permissions.length === 0) return { state: "denied" as const }

  const staff = await readStaffSession()
  return {
    state: "ready" as const,
    email: identity.email,
    roleLabel: casaRoleLabel(identity.globalOwner, membership?.template ?? null),
    permissions,
    serviceOnly: isCasaServiceOnly(permissions),
    sections: casaSectionsFor(permissions),
    restaurantAuthorized: identity.restaurantRole !== null,
    restaurantOpen: Boolean(staff && staff.uid === identity.uid),
  }
})

async function requireCasaPanel() {
  const panel = await readCasaPanel()
  if (panel.state === "closed") notFound()
  if (panel.state === "anonymous") redirect("/casa-admin/login")
  if (panel.state === "denied") redirect("/casa-admin/sin-acceso")
  return panel
}

async function requireCasaSection(section: CasaAdminSection) {
  const panel = await requireCasaPanel()
  if (!casaCanOpen(section, panel.permissions)) redirect(panel.serviceOnly ? "/casa-admin/atencion" : "/casa-admin")
  return panel
}

export { readCasaPanel, requireCasaPanel, requireCasaSection }
