import "server-only"

import { getAuth } from "firebase-admin/auth"
import { cookies } from "next/headers"

import {
  casaCookieSecure,
  casaSessionCookieName,
  casaSessionHandleCookieName,
  casaSessionMaxAgeMs,
} from "@/lib/casa/session-policy"
import { assertCasaAuthTarget } from "@/lib/casa/target"
import { getAdminApp } from "@/server/firebase/admin"
import { verifyCasaIdToken, verifyCasaSessionCookie } from "@/server/casa/authorization/identity"
import { bindCasaSessionHandle, newCasaSessionHandle, revokeCasaSessionCookie } from "@/server/casa/authorization/session-gate"

async function createCasaSession(idToken: string) {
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
  assertCasaAuthTarget()
  const jar = await cookies()
  const value = jar.get(casaSessionCookieName)?.value
  if (!value) return null
  const handle = jar.get(casaSessionHandleCookieName)?.value
  return verifyCasaSessionCookie(value, handle)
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

export { clearCasaSession, createCasaSession, readCasaSession }
