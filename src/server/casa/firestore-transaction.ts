import "server-only"

import { randomInt } from "node:crypto"

import { type Transaction } from "firebase-admin/firestore"

import { CasaDataError } from "@/lib/casa/errors"
import { getDb } from "@/server/firebase/firestore"

/** Cap acotado para emulador; producción puede revisarlo sin ampliar lógica. */
const casaReservationTransactionRetries = { attempts: 8, baseMs: 45, capMs: 650 } as const

function firestoreContention(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false
  const code = String(error.code)
  return code === "aborted" || code === "10" || code.includes("ABORTED")
}

async function runCasaTransaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
  try {
    return await getDb().runTransaction(work)
  } catch (error) {
    if (error instanceof CasaDataError) throw error
    if (firestoreContention(error)) throw new CasaDataError("conflict", "transaction")
    throw error
  }
}

function transactionRetryDelayMs(attempt: number) {
  const ceiling = Math.min(
    casaReservationTransactionRetries.capMs,
    casaReservationTransactionRetries.baseMs * 2 ** attempt,
  )
  return randomInt(0, ceiling + 1)
}

async function runCasaReservationTransaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
  let last: CasaDataError | null = null
  for (let attempt = 0; attempt < casaReservationTransactionRetries.attempts; attempt += 1) {
    try {
      return await runCasaTransaction(work)
    } catch (error) {
      if (!(error instanceof CasaDataError) || error.reason !== "transaction") throw error
      last = error
      if (attempt < casaReservationTransactionRetries.attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, transactionRetryDelayMs(attempt)))
      }
    }
  }
  throw new CasaDataError("conflict", "retry-exhausted")
}

export {
  casaReservationTransactionRetries,
  firestoreContention,
  runCasaReservationTransaction,
  runCasaTransaction,
}