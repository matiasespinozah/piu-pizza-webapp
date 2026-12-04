import "server-only"

import { randomBytes } from "node:crypto"

import { casaReservationEmulatorEnabled } from "@/lib/casa/reservation-preview"
import { credentialCookie, isDemoCredential, isDemoToken, maxAgeSeconds, tokenCookie } from "@/lib/casa/demo-tracking"

const demoOrigin = process.env.PIU_CASA_DEMO_ORIGIN ?? "http://127.0.0.1:3099"

function demoEnabled() {
  return casaReservationEmulatorEnabled()
}

function cookieOptions() {
  /** Path raíz: las rutas de seguimiento viven en `/api/casa/demo/*`, no bajo `/casa`. */
  return { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: maxAgeSeconds, secure: process.env.NODE_ENV === "production" }
}

function readCookie(header: string | null, name: string) {
  if (!header) return ""
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) return decodeURIComponent(rest.join("="))
  }
  return ""
}

function freshCredential() {
  return randomBytes(32).toString("hex")
}

async function postDemo(path: string, body: unknown) {
  const response = await fetch(`${demoOrigin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://127.0.0.1" },
    body: JSON.stringify(body),
  })
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { status: response.status, payload }
}

async function proxyAvailability(body: Record<string, unknown>) {
  return postDemo("/availability", body)
}

async function proxyReservation(body: Record<string, unknown>, credential: string) {
  return postDemo("/reservations", { ...body, idempotencyKey: credential })
}

async function proxyStatus(token: string) {
  return postDemo("/status", { token })
}

export { cookieOptions, demoEnabled, freshCredential, proxyAvailability, proxyReservation, proxyStatus, readCookie, credentialCookie, tokenCookie, isDemoCredential, isDemoToken }