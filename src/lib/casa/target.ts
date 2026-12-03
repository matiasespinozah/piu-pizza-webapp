import { CasaDataError } from "@/lib/casa/errors"

const loopbackEmulator = /^(127\.0\.0\.1|localhost):\d{2,5}$/
const productionProjectId = "piu-pizza-cl"

type CasaTarget = { host: string; project: string; mode: "emulator" | "production" }

function projectId(env: Record<string, string | undefined>) {
  return env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ""
}

function emulatorHost(env: Record<string, string | undefined>) {
  return env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST || ""
}

/**
 * Casa en el proyecto real solo si el hosting lo pide de forma explícita.
 * Apagado por defecto. Un emulador presente anula la bandera: no se mezclan destinos.
 */
function casaProductionEnabled(env: Record<string, string | undefined> = process.env) {
  if (env.PIU_CASA_PRODUCTION !== "on") return false
  if (emulatorHost(env)) return false
  return projectId(env) === productionProjectId
}

function assertCasaDataTarget(env: Record<string, string | undefined> = process.env): CasaTarget {
  if (casaProductionEnabled(env)) {
    return { host: "", project: productionProjectId, mode: "production" }
  }
  const host = env.FIRESTORE_EMULATOR_HOST ?? ""
  if (!loopbackEmulator.test(host)) throw new CasaDataError("production-blocked")
  const project = projectId(env)
  if (!project.startsWith("demo-") || project === productionProjectId) throw new CasaDataError("production-blocked")
  return { host, project, mode: "emulator" }
}

/** Auth de Casa: emulador demo, o el proyecto real cuando `PIU_CASA_PRODUCTION=on`. */
function assertCasaAuthTarget(env: Record<string, string | undefined> = process.env) {
  if (casaProductionEnabled(env)) {
    return { host: "", project: productionProjectId, mode: "production" as const, authHost: "" }
  }
  const data = assertCasaDataTarget(env)
  const authHost = env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
  if (!loopbackEmulator.test(authHost)) throw new CasaDataError("production-blocked")
  if (env.NODE_ENV === "production") throw new CasaDataError("production-blocked")
  if (env.PIU_FIREBASE_DATA === "on") throw new CasaDataError("production-blocked")
  return { ...data, authHost }
}

export { assertCasaAuthTarget, assertCasaDataTarget, casaProductionEnabled }
