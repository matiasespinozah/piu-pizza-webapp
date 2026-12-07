import "server-only"

import type { CollectionReference, DocumentReference } from "firebase-admin/firestore"

import { CASA_BRANCH_ID } from "@/lib/casa/ids"
import type { CasaCollection } from "@/lib/casa/locations"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { getDb } from "@/server/firebase/firestore"

const operationsDocId = "operations" as const

function casaBranchRef() {
  assertCasaDataTarget()
  return getDb().collection("branches").doc(CASA_BRANCH_ID)
}

function casaCollectionRef(name: CasaCollection): CollectionReference {
  return casaBranchRef().collection(name)
}

function casaOperationsSettingsRef(): DocumentReference {
  return casaCollectionRef("settings").doc(operationsDocId)
}

export { casaBranchRef, casaCollectionRef, casaOperationsSettingsRef, operationsDocId }