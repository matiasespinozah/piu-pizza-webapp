import "server-only"

import { getAuth } from "firebase-admin/auth"

import { CasaAccessError } from "@/lib/casa/access"
import { parseCasaIdentity, type CasaIdentity } from "@/lib/casa/membership"
import { assertCasaAuthTarget } from "@/lib/casa/target"
import { markVerified, type VerifiedCasaIdentity } from "@/lib/casa/verified"
import { readStaffRole } from "@/lib/auth/roles"
import { authTimeIsFresh } from "@/lib/auth/session-policy"
import { resolveCasaMembership } from "@/server/casa/authorization/service"
import { assertCasaSessionBinding, assertCasaSessionNotRevoked } from "@/server/casa/authorization/session-gate"
import { getAdminApp } from "@/server/firebase/admin"
import { getDb } from "@/server/firebase/firestore"

function auth() {
  return getAuth(getAdminApp())
}

function authCode(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return ""
  return String(error.code)
}

function mapAuthFailure(error: unknown): never {
  const code = authCode(error)
  if (code === "auth/id-token-revoked" || code === "auth/session-cookie-revoked" || code === "auth/user-disabled") {
    throw new CasaAccessError(code === "auth/user-disabled" ? "account-disabled" : "revoked-session")
  }
  throw new CasaAccessError("invalid-session")
}

/** La ficha de Restaurant solo se lee. Un documento ausente conserva al primer propietario. */
async function ownerFromDirectory(uid: string) {
  const snap = await getDb().collection("staff").doc(uid).get()
  if (!snap.exists) return true
  const status = snap.get("status")
  return status === "active"
}

async function identityFromUser(uid: string, email: string, emailVerified: boolean): Promise<VerifiedCasaIdentity> {
  const user = await auth().getUser(uid)
  if (user.disabled) throw new CasaAccessError("account-disabled")
  const restaurantRole = readStaffRole(user.customClaims?.role)
  const globalOwner = restaurantRole === "superadmin" && (await ownerFromDirectory(uid))
  const identity: CasaIdentity = parseCasaIdentity({
    authenticated: true,
    uid: user.uid,
    account: "active",
    session: "valid",
    globalOwner,
    restaurantRole,
    email: email || user.email || "",
    emailVerified: emailVerified || user.emailVerified === true,
  })
  return markVerified(identity)
}

async function verifyCasaIdToken(idToken: string) {
  const target = assertCasaAuthTarget()
  try {
    const decoded = await auth().verifyIdToken(idToken, true)
    if (decoded.aud !== target.project) throw new CasaAccessError("invalid-session")
    if (!authTimeIsFresh(decoded.auth_time)) throw new CasaAccessError("invalid-session")
    if (typeof decoded.uid !== "string") throw new CasaAccessError("unauthenticated")
    return identityFromUser(decoded.uid, typeof decoded.email === "string" ? decoded.email : "", decoded.email_verified === true)
  } catch (error) {
    if (error instanceof CasaAccessError) throw error
    mapAuthFailure(error)
  }
}

async function verifyCasaSessionCookie(value: string, handle?: string | null) {
  const target = assertCasaAuthTarget()
  try {
    const decoded = await auth().verifySessionCookie(value, true)
    if (decoded.aud !== target.project) throw new CasaAccessError("invalid-session")
    if (typeof decoded.exp === "number" && decoded.exp * 1000 <= Date.now()) throw new CasaAccessError("invalid-session")
    if (typeof decoded.uid !== "string") throw new CasaAccessError("unauthenticated")
    await assertCasaSessionNotRevoked(value, handle)
    await assertCasaSessionBinding(handle, decoded.uid, value)
    const identity = await identityFromUser(decoded.uid, typeof decoded.email === "string" ? decoded.email : "", decoded.email_verified === true)
    if (!identity.globalOwner) {
      const membership = await resolveCasaMembership(decoded.uid)
      if (!membership || membership.status !== "active") throw new CasaAccessError("membership-suspended")
    }
    return identity
  } catch (error) {
    if (error instanceof CasaAccessError) throw error
    mapAuthFailure(error)
  }
}

export { verifyCasaIdToken, verifyCasaSessionCookie }
