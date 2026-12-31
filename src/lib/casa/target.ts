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

/** El panel y las APIs administrativas de Casa solo abren con la bandera de producción. */
function casaAdminEnabled(env: Record<string, string | undefined> = process.env) {
  return env.PIU_CASA_PRODUCTION === "on"
}

/**
 * Correos, recordatorios y barridos de Casa.
 * En el emulador demo siguen ensayables. En producción exigen `PIU_CASA_PRODUCTION=on`.
 */
function casaBackgroundJobsEnabled(env: Record<string, string | undefined> = process.env) {
  try {
    const target = assertCasaDataTarget(env)
    if (target.mode === "emulator") return true
    return casaAdminEnabled(env)
  } catch {
    return false
  }
}

/** El respaldo horario de Casa solo corre con la bandera de producción. Independiente de App Hosting. */
function casaPeriodicBackupEnabled(env: Record<string, string | undefined> = process.env) {
  return env.PIU_CASA_PRODUCTION === "on"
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

export {
  assertCasaAuthTarget,
  assertCasaDataTarget,
  casaAdminEnabled,
  casaBackgroundJobsEnabled,
  casaPeriodicBackupEnabled,
  casaProductionEnabled,
}
