import "server-only"

import { createHash, randomBytes } from "node:crypto"

import { CasaAccessError } from "@/lib/casa/access"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { casaDocumentRef } from "@/server/casa/store"

function casaSessionFingerprint(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 40)
}

function casaSessionHandleId(handle: string) {
  return createHash("sha256").update(`handle:${handle}`).digest("hex").slice(0, 40)
}

function newCasaSessionHandle() {
  return randomBytes(24).toString("hex")
}

async function writeSessionRevocation(id: string, uid: string) {
  assertCasaDataTarget()
  try {
    await casaDocumentRef("sessionRevocations", id).create({
      fixture: true,
      purpose: "test",
      uid,
      revokedAt: new Date().toISOString(),
    })
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : ""
    if (code !== "6" && !code.includes("ALREADY_EXISTS")) throw error
  }
}

async function isCasaSessionRevoked(value: string) {
  assertCasaDataTarget()
  const snap = await casaDocumentRef("sessionRevocations", casaSessionFingerprint(value)).get()
  return snap.exists
}

async function isCasaSessionHandleRevoked(handle: string) {
  assertCasaDataTarget()
  const snap = await casaDocumentRef("sessionRevocations", casaSessionHandleId(handle)).get()
  return snap.exists
}

async function revokeCasaSessionCookie(value: string, uid: string, handle?: string | null) {
  await writeSessionRevocation(casaSessionFingerprint(value), uid)
  if (handle) await writeSessionRevocation(casaSessionHandleId(handle), uid)
}

async function revokeCasaSessionHandle(handle: string, uid: string) {
  await writeSessionRevocation(casaSessionHandleId(handle), uid)
}

async function assertCasaSessionNotRevoked(value: string, handle?: string | null) {
  if (handle) {
    if (await isCasaSessionHandleRevoked(handle)) throw new CasaAccessError("revoked-session")
    return
  }
  if (await isCasaSessionRevoked(value)) throw new CasaAccessError("revoked-session")
}

async function bindCasaSessionHandle(handle: string, uid: string, cookieValue: string) {
  assertCasaDataTarget()
  await casaDocumentRef("sessionBindings", casaSessionHandleId(handle)).set({
    fixture: true,
    purpose: "test",
    uid,
    cookieFingerprint: casaSessionFingerprint(cookieValue),
    createdAt: new Date().toISOString(),
  })
}

async function assertCasaSessionBinding(handle: string | null | undefined, uid: string, cookieValue: string) {
  if (!handle) throw new CasaAccessError("invalid-session")
  const snap = await casaDocumentRef("sessionBindings", casaSessionHandleId(handle)).get()
  if (!snap.exists) throw new CasaAccessError("invalid-session")
  const data = snap.data()
  if (data?.uid !== uid) throw new CasaAccessError("invalid-session")
  if (data?.cookieFingerprint !== casaSessionFingerprint(cookieValue)) throw new CasaAccessError("invalid-session")
}

export {
  assertCasaSessionBinding,
  assertCasaSessionNotRevoked,
  bindCasaSessionHandle,
  isCasaSessionHandleRevoked,
  isCasaSessionRevoked,
  newCasaSessionHandle,
  revokeCasaSessionCookie,
  revokeCasaSessionHandle,
}