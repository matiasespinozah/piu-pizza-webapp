import "server-only"

import type { QueryDocumentSnapshot } from "firebase-admin/firestore"

import { archiveRow, archiveSheetLimit, type ArchiveRead, type ArchiveReservation } from "@/lib/reservations/backup-archive"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

async function readCasaArchive(): Promise<ArchiveRead> {
  assertCasaDataTarget()
  const rows: ArchiveReservation[] = []
  let cursor: QueryDocumentSnapshot | null = null
  const collection = getDb().collection("branches").doc("casa-piu").collection("reservations")
  for (let page = 0; page < 5000; page += 1) {
    let query = collection.orderBy("__name__").limit(200)
    if (cursor) query = query.startAfter(cursor)
    const snap = await query.get()
    for (const doc of snap.docs) {
      const parsed = archiveRow(doc.id, doc.data(), "casa")
      if (parsed) rows.push(parsed)
    }
    if (snap.size < 200) return { complete: true, rows }
    if (rows.length >= archiveSheetLimit) return { complete: false }
    cursor = snap.docs.at(-1) ?? null
  }
  return { complete: false }
}

export { readCasaArchive }
