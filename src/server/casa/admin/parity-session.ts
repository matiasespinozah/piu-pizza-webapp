import "server-only"

import type { StaffRole, StaffSession } from "@/lib/auth/roles"
import { CasaAccessError } from "@/lib/casa/access"
import { isVerifiedCasaIdentity } from "@/lib/casa/verified"
import { requireCasaPermission } from "@/server/casa/authorization/service"
import { liveStaffSession } from "@/server/auth/live-session"

async function casaParityStaffSession(actor: unknown, permission: "reservations.read" | "settings.policies" = "reservations.read"): Promise<StaffSession> {
  if (!isVerifiedCasaIdentity(actor)) throw new CasaAccessError("invalid-identity")
  const live = await liveStaffSession({ uid: actor.uid })
  if (live && live.role === "superadmin") return live
  if (live && (live.role === "admin" || live.role === "mesero")) return live
  await requireCasaPermission(actor, permission)
  const role: StaffRole = permission === "reservations.read" ? "admin" : "admin"
  return { uid: actor.uid, role, email: actor.email ?? "", displayName: "" }
}

export { casaParityStaffSession }