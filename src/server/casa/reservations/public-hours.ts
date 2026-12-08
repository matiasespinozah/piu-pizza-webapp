import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { catalogCacheLife } from "@/lib/catalog/public-cache"
import { casaPublicProfile } from "@/lib/casa/public"
import { firebaseDataAccessEnabled } from "@/lib/firebase/access"
import { defaultOperationRules, readOperationRules } from "@/lib/reservations/operations"
import { hoursLines, type HoursLine, type WeekSchedule } from "@/lib/reservations/schedule"
import { casaOperationsSettingsRef } from "@/server/casa/reservations/parity-firestore"

async function readCachedCasaWeek(): Promise<WeekSchedule> {
  "use cache"
  cacheLife(catalogCacheLife)
  cacheTag("casa-operations")

  const snap = await casaOperationsSettingsRef().get()
  const rules = readOperationRules(snap.data()) ?? defaultOperationRules()
  return rules.week
}

async function getCasaPublicOpeningHours(): Promise<HoursLine[]> {
  if (!firebaseDataAccessEnabled()) return casaPublicProfile().hours
  return hoursLines(await readCachedCasaWeek())
}

export { getCasaPublicOpeningHours }