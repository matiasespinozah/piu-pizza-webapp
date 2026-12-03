import { CasaDataError } from "@/lib/casa/errors"

const loopbackEmulator = /^(127\.0\.0\.1|localhost):\d{2,5}$/

/**
 * Este hito no escribe ni lee el proyecto real.
 * `PIU_FIREBASE_DATA=on` no alcanza: sin emulador de loopback y proyecto demo, se rechaza.
 * El Admin SDK no consulta las reglas, así que el bloqueo tiene que estar en este proceso.
 */
function assertCasaDataTarget(env: Record<string, string | undefined> = process.env) {
  const host = env.FIRESTORE_EMULATOR_HOST ?? ""
  if (!loopbackEmulator.test(host)) throw new CasaDataError("production-blocked")
  const project = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ""
  if (!project.startsWith("demo-") || project === "piu-pizza-cl") throw new CasaDataError("production-blocked")
  return { host, project }
}

/** Auth y Firestore de prueba, en loopback y en un proyecto demo. Nunca producción. */
function assertCasaAuthTarget(env: Record<string, string | undefined> = process.env) {
  const data = assertCasaDataTarget(env)
  const authHost = env.FIREBASE_AUTH_EMULATOR_HOST ?? ""
  if (!loopbackEmulator.test(authHost)) throw new CasaDataError("production-blocked")
  if (env.NODE_ENV === "production") throw new CasaDataError("production-blocked")
  if (env.PIU_FIREBASE_DATA === "on") throw new CasaDataError("production-blocked")
  return { ...data, authHost }
}

export { assertCasaAuthTarget, assertCasaDataTarget }
