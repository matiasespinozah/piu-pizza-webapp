import "server-only"

import { timingSafeEqual } from "node:crypto"

function maintenanceDevPinConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(env.PIU_MAINTENANCE_DEV_PIN?.trim())
}

function verifyMaintenanceDevPin(candidate: string | null | undefined, env: NodeJS.ProcessEnv = process.env) {
  const expected = env.PIU_MAINTENANCE_DEV_PIN?.trim() ?? ""
  const value = candidate?.trim() ?? ""
  if (!expected || !value || expected.length !== value.length) return false
  return timingSafeEqual(Buffer.from(expected), Buffer.from(value))
}

export { maintenanceDevPinConfigured, verifyMaintenanceDevPin }