import "server-only"

import type { QueryDocumentSnapshot } from "firebase-admin/firestore"

import { readVenueArchive } from "@/lib/reservations/backup-archive"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

async function readCasaArchive() {
  assertCasaDataTarget()
  const collection = getDb().collection("branches").doc("casa-piu").collection("reservations")
  return readVenueArchive(async (cursor) => {
    let query = collection.orderBy("__name__").limit(200)
    if (cursor) query = query.startAfter(cursor as QueryDocumentSnapshot)
    const snap = await query.get()
    return { size: snap.size, docs: snap.docs }
  }, "casa")
}

export { readCasaArchive }