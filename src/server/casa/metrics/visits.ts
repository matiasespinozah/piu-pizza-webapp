import "server-only"

import { FieldValue } from "firebase-admin/firestore"

import type { CasaVisitBeacon } from "@/lib/casa/metrics/visit"
import { firebaseDataAccessEnabled } from "@/lib/firebase/access"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

function casaDayRef(day: string) {
  assertCasaDataTarget()
  return getDb().collection("branches").doc("casa-piu").collection("metricsDays").doc(day)
}

/** Una escritura al documento del día de Casa. Nunca usa `metricsDays` de Restaurant. */
async function recordCasaVisit(beacon: CasaVisitBeacon, now = new Date()) {
  if (!firebaseDataAccessEnabled()) return
  assertCasaDataTarget()
  const patch: Record<string, FieldValue> =
    beacon.surface === "casa-home"
      ? { homeOpens: FieldValue.increment(1), homeSeconds: FieldValue.increment(beacon.seconds) }
      : beacon.surface === "casa-carta"
        ? { cartaOpens: FieldValue.increment(1), cartaSeconds: FieldValue.increment(beacon.seconds) }
        : {
            reservationOpens: FieldValue.increment(1),
            reservationSeconds: FieldValue.increment(beacon.seconds),
            ...(beacon.reached ? { reservationReached: FieldValue.increment(1) } : {}),
            ...(beacon.savedSeconds
              ? {
                  reservationSaved: FieldValue.increment(1),
                  reservationSavedSeconds: FieldValue.increment(beacon.savedSeconds),
                  reservationSavedSamples: FieldValue.increment(1),
                }
              : {}),
          }
  await casaDayRef(todayIsoInSantiago(now)).set({ fixture: true, purpose: "test", ...patch }, { merge: true })
}

export { recordCasaVisit }