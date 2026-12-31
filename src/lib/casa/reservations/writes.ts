import { casaProductionEnabled } from "@/lib/casa/target"
import { firebaseDataAccessEnabled } from "@/lib/firebase/access"

function flagOn(value: string | undefined) {
  return value?.trim().toLowerCase() === "on"
}

function casaReservationTargetEnabled(env: Record<string, string | undefined>) {
  if (env.GCLOUD_PROJECT === "piu-pizza-cl" && env.FIRESTORE_EMULATOR_HOST) return false
  if (env.FIRESTORE_EMULATOR_HOST) return true
  return casaProductionEnabled(env) && firebaseDataAccessEnabled(env)
}

/** Escrituras de reservas Casa bajo `branches/casa-piu/`. Misma política que Restaurant, interruptor propio. */
function casaReservationWritesEnabled(env: Record<string, string | undefined> = process.env) {
  if (!flagOn(env.PIU_CASA_RESERVATIONS_WRITES)) return false
  return casaReservationTargetEnabled(env)
}

function casaReservationStatusEnabled(env: Record<string, string | undefined> = process.env) {
  if (!flagOn(env.PIU_CASA_RESERVATION_STATUS)) return false
  return casaReservationTargetEnabled(env)
}

export { casaReservationStatusEnabled, casaReservationWritesEnabled }