import "server-only"

import { NextResponse } from "next/server"

import { CasaAccessError } from "@/lib/casa/access"
import { CasaDataError } from "@/lib/casa/errors"
import { casaRequestIsTrusted } from "@/lib/casa/session-policy"
import { assertCasaAuthTarget, casaAdminEnabled } from "@/lib/casa/target"

const noStore = { "Cache-Control": "no-store" }

function casaJson(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: noStore })
}

function casaStatus(error: unknown) {
  if (error instanceof CasaDataError && error.code === "production-blocked") return 404
  if (error instanceof CasaAccessError) {
    if (error.code === "unauthenticated" || error.code === "invalid-session" || error.code === "revoked-session") return 401
    if (error.code === "stale-revision") return 409
    if (error.code === "invalid-identity" || error.code === "unknown-permission") return 400
    return 403
  }
  if (error instanceof CasaDataError && error.code === "conflict") return 409
  if (error instanceof CasaDataError && (error.code === "invalid-id" || error.code === "invalid-document")) return 400
  return 400
}

function casaFailed(error: unknown) {
  const message = error instanceof Error && error.message.trim() ? error.message : undefined
  return casaJson({ ok: false, ...(message ? { message } : {}) }, casaStatus(error))
}

function casaClosed() {
  if (!casaAdminEnabled()) return casaJson({ ok: false }, 404)
  try {
    assertCasaAuthTarget()
    return null
  } catch {
    return casaJson({ ok: false }, 404)
  }
}

function casaTrusted(request: Request) {
  return casaRequestIsTrusted({
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    requestedWith: request.headers.get("x-piu-casa-requested-with"),
  })
}

export { casaClosed, casaFailed, casaJson, casaTrusted }
