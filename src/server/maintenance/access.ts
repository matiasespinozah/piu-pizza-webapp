import "server-only"

import { NextResponse } from "next/server"

import { readStaffSession } from "@/server/auth/session"
import { readCasaSession } from "@/server/casa/authorization/session"
import { maintenanceAccessDenied } from "@/server/maintenance/gate"
import { isMaintenanceActive } from "@/server/maintenance/settings"

const noStore = { "Cache-Control": "no-store" }

async function maintenanceOwnerSession() {
  const session = await readStaffSession()
  if (session?.role === "superadmin") return true
  try {
    const casa = await readCasaSession()
    return casa?.globalOwner === true
  } catch {
    return false
  }
}

async function maintenanceAllowsOwner() {
  if (!(await isMaintenanceActive())) return true
  return maintenanceOwnerSession()
}

async function maintenanceApiBlocked(request: Request) {
  const path = new URL(request.url).pathname
  const live = await isMaintenanceActive()
  const session = await readStaffSession()
  if (!maintenanceAccessDenied(session?.role ?? null, live, path)) return null
  if (live && (await maintenanceOwnerSession())) return null
  return NextResponse.json({ ok: false, maintenance: true }, { status: 503, headers: noStore })
}

export { maintenanceAllowsOwner, maintenanceApiBlocked, maintenanceOwnerSession }