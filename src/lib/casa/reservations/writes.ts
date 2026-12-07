import { firebaseDataAccessEnabled } from "@/lib/firebase/access"

function flagOn(value: string | undefined) {
  return value?.trim().toLowerCase() === "on"
}

/** Escrituras de reservas Casa bajo `branches/casa-piu/`. Misma política que Restaurant, interruptor propio. */
function casaReservationWritesEnabled(env: Record<string, string | undefined> = process.env) {
  if (!flagOn(env.PIU_CASA_RESERVATIONS_WRITES)) return false
  if (env.GCLOUD_PROJECT === "piu-pizza-cl" && env.FIRESTORE_EMULATOR_HOST) return false
  return Boolean(env.FIRESTORE_EMULATOR_HOST) || firebaseDataAccessEnabled(env)
}

function casaReservationStatusEnabled(env: Record<string, string | undefined> = process.env) {
  if (!flagOn(env.PIU_CASA_RESERVATION_STATUS)) return false
  if (env.GCLOUD_PROJECT === "piu-pizza-cl" && env.FIRESTORE_EMULATOR_HOST) return false
  return Boolean(env.FIRESTORE_EMULATOR_HOST) || firebaseDataAccessEnabled(env)
}

export { casaReservationStatusEnabled, casaReservationWritesEnabled }