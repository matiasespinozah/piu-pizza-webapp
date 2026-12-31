import { redirect } from "next/navigation"

import { homeForRole } from "@/lib/auth/permissions"
import { casaAdminEnabled } from "@/lib/casa/target"
import { readStaffSession } from "@/server/auth/session"
import { linkCasaSessionFromStaff, readCasaSession } from "@/server/casa/authorization/session"

export async function GET() {
  const staff = await readStaffSession()
  if (!staff || staff.role !== "superadmin") redirect("/admin/login")
  if (!casaAdminEnabled()) redirect(homeForRole(staff.role))

  try {
    const current = await readCasaSession()
    if (current?.globalOwner) redirect("/casa-admin")
  } catch {
    // Cookie de Casa inválida: se intenta enlazar de nuevo.
  }

  try {
    const identity = await linkCasaSessionFromStaff()
    if (identity?.globalOwner) redirect("/casa-admin")
  } catch {
    // Casa no disponible: el propietario sigue en Restaurant.
  }

  redirect(homeForRole(staff.role))
}
