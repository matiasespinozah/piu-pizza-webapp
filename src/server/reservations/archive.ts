import "server-only"

import type { QueryDocumentSnapshot } from "firebase-admin/firestore"

import { archiveRow, archiveSheetLimit, type ArchiveRead, type ArchiveReservation } from "@/lib/reservations/backup-archive"
import { getDb } from "@/server/firebase/firestore"

async function readPagedArchive(collectionPath: "reservations" | "casa", venue: "restaurant" | "casa"): Promise<ArchiveRead> {
  const db = getDb()
  const collection = venue === "casa" ? db.collection("branches").doc("casa-piu").collection("reservations") : db.collection(collectionPath)
  const rows: ArchiveReservation[] = []
  let cursor: QueryDocumentSnapshot | null = null
  for (let page = 0; page < 5000; page += 1) {
    let query = collection.orderBy("__name__").limit(200)
    if (cursor) query = query.startAfter(cursor)
    const snap = await query.get()
    for (const doc of snap.docs) {
      const parsed = archiveRow(doc.id, doc.data(), venue)
      if (parsed) rows.push(parsed)
    }
    if (snap.size < 200) return { complete: true, rows }
    if (rows.length >= archiveSheetLimit) return { complete: false }
    cursor = snap.docs.at(-1) ?? null
  }
  return { complete: false }
}

function readRestaurantArchive() {
  return readPagedArchive("reservations", "restaurant")
}

export { readRestaurantArchive }
