import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { casaSessionCookieName } from "@/lib/casa/session-policy"
import { readStaffSession } from "@/server/auth/session"
import { linkCasaSessionFromStaff, readCasaSession } from "@/server/casa/authorization/session"

export async function GET() {
  const staff = await readStaffSession()
  if (!staff || staff.role !== "superadmin") redirect("/admin/login")

  const hadCasaCookie = Boolean((await cookies()).get(casaSessionCookieName)?.value)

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

  if (hadCasaCookie) redirect("/casa-admin")

  redirect("/admin/establecimientos?casa=no")
}