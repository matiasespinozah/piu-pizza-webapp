import { CasaAccessError } from "@/lib/casa/access"
import { parseCasaIdentity, type CasaIdentity } from "@/lib/casa/membership"

const brand = Symbol.for("piu.casa.verified")

type VerifiedCasaIdentity = CasaIdentity & { readonly [brand]: true }

function markVerified(identity: CasaIdentity): VerifiedCasaIdentity {
  return Object.assign(identity, { [brand]: true as const })
}

function isVerifiedCasaIdentity(value: unknown): value is VerifiedCasaIdentity {
  return Boolean(value) && typeof value === "object" && (value as { [brand]?: unknown })[brand] === true
}

/**
 * Identidad del Hito 7A. No vale como autenticación: se apaga en producción
 * y también cuando el emulador de Auth está presente.
 */
function sealSimulatedCasaIdentity(data: unknown): VerifiedCasaIdentity {
  if (process.env.NODE_ENV === "production") throw new CasaAccessError("invalid-identity")
  if (process.env.PIU_CASA_SIMULATED_IDENTITY !== "on") throw new CasaAccessError("invalid-identity")
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new CasaAccessError("invalid-identity")
  return markVerified(parseCasaIdentity(data))
}

export { isVerifiedCasaIdentity, markVerified, sealSimulatedCasaIdentity }
export type { VerifiedCasaIdentity }
