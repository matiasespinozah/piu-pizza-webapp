import "server-only"

import { getAuth } from "firebase-admin/auth"
import { cookies } from "next/headers"

import {
  casaCookieSecure,
  casaSessionCookieName,
  casaSessionHandleCookieName,
  casaSessionMaxAgeMs,
} from "@/lib/casa/session-policy"
import { sessionCookieName } from "@/lib/auth/session-policy"
import { assertCasaAuthTarget, casaAdminEnabled } from "@/lib/casa/target"
import { readStaffSession } from "@/server/auth/session"
import { getAdminApp } from "@/server/firebase/admin"
import { CasaDataError } from "@/lib/casa/errors"
import { verifyCasaIdToken, verifyCasaSessionCookie } from "@/server/casa/authorization/identity"
import {
  assertCasaSessionNotRevoked,
  bindCasaSessionHandle,
  newCasaSessionHandle,
  revokeCasaSessionCookie,
} from "@/server/casa/authorization/session-gate"

async function createCasaSession(idToken: string) {
  if (!casaAdminEnabled()) throw new CasaDataError("production-blocked")
  assertCasaAuthTarget()
  const identity = await verifyCasaIdToken(idToken)
  const value = await getAuth(getAdminApp()).createSessionCookie(idToken, { expiresIn: casaSessionMaxAgeMs })
  const handle = newCasaSessionHandle()
  const jar = await cookies()
  const cookieOptions = {
    httpOnly: true,
    secure: casaCookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: casaSessionMaxAgeMs / 1000,
  }
  jar.set(casaSessionCookieName, value, cookieOptions)
  jar.set(casaSessionHandleCookieName, handle, cookieOptions)
  await bindCasaSessionHandle(handle, identity.uid, value)
  return identity
}

async function readCasaSession() {
  if (!casaAdminEnabled()) return null
  assertCasaAuthTarget()
  const jar = await cookies()
  const value = jar.get(casaSessionCookieName)?.value
  if (!value) return null
  const handle = jar.get(casaSessionHandleCookieName)?.value
  return verifyCasaSessionCookie(value, handle)
}

/**
 * Si el usuario ya entró al panel Restaurant (`piu_session`), abre Casa con la misma
 * cookie de Firebase y un handle propio, sin pedir contraseña otra vez.
 */
async function linkCasaSessionFromStaff() {
  if (!casaAdminEnabled()) return null
  assertCasaAuthTarget()
  try {
    const current = await readCasaSession()
    if (current) return current
  } catch {
    // Cookie de Casa inválida o revocada: se intenta enlazar de nuevo.
  }

  const staff = await readStaffSession()
  if (!staff || staff.role !== "superadmin") return null

  const jar = await cookies()
  const staffValue = jar.get(sessionCookieName)?.value
  if (!staffValue) return null

  try {
    const decoded = await getAuth(getAdminApp()).verifySessionCookie(staffValue, true)
    if (decoded.uid !== staff.uid) return null
    await assertCasaSessionNotRevoked(staffValue, null)

    const cookieOptions = {
      httpOnly: true,
      secure: casaCookieSecure(),
      sameSite: "lax" as const,
      path: "/",
      maxAge: casaSessionMaxAgeMs / 1000,
    }
    const handle = newCasaSessionHandle()
    jar.set(casaSessionCookieName, staffValue, cookieOptions)
    jar.set(casaSessionHandleCookieName, handle, cookieOptions)
    await bindCasaSessionHandle(handle, staff.uid, staffValue)
    return await verifyCasaSessionCookie(staffValue, handle)
  } catch {
    jar.delete(casaSessionCookieName)
    jar.delete(casaSessionHandleCookieName)
    return null
  }
}

/** Borra la cookie e invalida ese ticket de Casa sin revocar el usuario de Auth (Restaurant seguiría abierto). */
async function clearCasaSession() {
  const jar = await cookies()
  const value = jar.get(casaSessionCookieName)?.value
  const handle = jar.get(casaSessionHandleCookieName)?.value
  if (value) {
    try {
      assertCasaAuthTarget()
      const decoded = await getAuth(getAdminApp()).verifySessionCookie(value, false)
      if (typeof decoded.uid === "string") await revokeCasaSessionCookie(value, decoded.uid, handle)
    } catch {
      // Si la cookie ya no sirve, igual se borra del navegador.
    }
  }
  jar.delete(casaSessionCookieName)
  jar.delete(casaSessionHandleCookieName)
}

export { clearCasaSession, createCasaSession, linkCasaSessionFromStaff, readCasaSession }
