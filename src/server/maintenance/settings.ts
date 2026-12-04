import "server-only"

import { connection } from "next/server"
import { cache } from "react"

import { maintenanceHostingArmed, maintenanceLockId, maintenanceLocksUntilConfigured } from "@/lib/maintenance/config"
import {
  applyMaintenanceDeployLock,
  isoWindowFromLocal,
  resolveMaintenanceState,
  type MaintenanceDocument,
  type MaintenanceMode,
  type MaintenanceState,
} from "@/lib/maintenance/schedule"
import { collections } from "@/lib/firebase/model"
import { firebaseDataAccessEnabled } from "@/lib/firebase/access"
import { getDb } from "@/server/firebase/firestore"

const maintenanceDocId = "maintenance"

type MaintenanceSettings = MaintenanceState & { armed: boolean }

const emptyDoc: MaintenanceDocument = { mode: "off", scheduledStartAt: null, scheduledEndAt: null, updatedAt: null, updatedBy: null }

function mergeState(doc: MaintenanceDocument, now?: Date): MaintenanceSettings {
  return { armed: maintenanceHostingArmed(), ...resolveMaintenanceState(doc, now) }
}

async function readMaintenanceDocument(): Promise<MaintenanceDocument> {
  if (!maintenanceHostingArmed() || !firebaseDataAccessEnabled()) return emptyDoc
  const snap = await getDb().collection(collections.restaurantSettings).doc(maintenanceDocId).get()
  if (!snap.exists) {
    const missing = maintenanceLocksUntilConfigured()
      ? { mode: "now" as const, enabled: true, scheduledStartAt: null, scheduledEndAt: null, updatedAt: null, updatedBy: null }
      : emptyDoc
    return applyMaintenanceDeployLock(missing, maintenanceLockId())
  }
  return applyMaintenanceDeployLock((snap.data() ?? {}) as MaintenanceDocument, maintenanceLockId())
}

const readMaintenanceSettings = cache(async (): Promise<MaintenanceSettings> => {
  await connection()
  const doc = await readMaintenanceDocument()
  return mergeState(doc)
})

async function isMaintenanceActive(now?: Date) {
  await connection()
  if (!maintenanceHostingArmed()) return false
  const doc = await readMaintenanceDocument()
  return resolveMaintenanceState(doc, now).live
}

type MaintenanceWrite =
  | { intent: "cancel" }
  | { intent: "extend"; extendHours: number }
  | { intent: "save"; mode: MaintenanceMode; start?: { date: string; time: string }; end?: { date: string; time: string } }
  | { intent: "toggle"; enabled: boolean }

async function saveMaintenanceSettings(uid: string, input: MaintenanceWrite) {
  const ref = getDb().collection(collections.restaurantSettings).doc(maintenanceDocId)
  const current = (await ref.get()).data() as MaintenanceDocument | undefined
  const stamp = new Date().toISOString()
  const next: MaintenanceDocument = { updatedAt: stamp, updatedBy: uid }

  if (input.intent === "cancel") {
    next.mode = "off"
    next.scheduledStartAt = null
    next.scheduledEndAt = null
    next.enabled = false
    next.deployLockId = maintenanceLockId()
  } else if (input.intent === "extend") {
    const state = resolveMaintenanceState(current ?? {})
    const endMs = state.scheduledEndAt ? Date.parse(state.scheduledEndAt) : Date.now()
    next.mode = "scheduled"
    next.scheduledStartAt = state.scheduledStartAt
    next.scheduledEndAt = new Date(endMs + input.extendHours * 3_600_000).toISOString()
    next.enabled = false
  } else if (input.intent === "toggle") {
    next.mode = input.enabled ? "now" : "off"
    next.scheduledStartAt = null
    next.scheduledEndAt = null
    next.enabled = input.enabled
    if (!input.enabled) next.deployLockId = maintenanceLockId()
  } else if (input.mode === "off") {
    next.mode = "off"
    next.scheduledStartAt = null
    next.scheduledEndAt = null
    next.enabled = false
    next.deployLockId = maintenanceLockId()
  } else if (input.mode === "now") {
    next.mode = "now"
    next.scheduledStartAt = null
    next.scheduledEndAt = null
    next.enabled = true
  } else {
    if (!input.start || !input.end) throw new Error("missing-window")
    const window = isoWindowFromLocal(input.start, input.end)
    next.mode = "scheduled"
    next.scheduledStartAt = window.scheduledStartAt
    next.scheduledEndAt = window.scheduledEndAt
    next.enabled = false
  }

  await ref.set(next, { merge: true })
  return mergeState({ ...current, ...next })
}

/** Compatibilidad con el toggle simple anterior. */
async function setMaintenanceEnabled(uid: string, enabled: boolean) {
  return saveMaintenanceSettings(uid, { intent: "toggle", enabled })
}

export { isMaintenanceActive, mergeState, readMaintenanceDocument, readMaintenanceSettings, saveMaintenanceSettings, setMaintenanceEnabled }
export type { MaintenanceSettings, MaintenanceWrite }