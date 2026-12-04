import { reservationConfig } from "@/lib/reservations/configuration"
import { instantInSantiago, santiagoParts } from "@/lib/reservations/schedule"

const maintenanceBranches = [
  { id: "restaurant", label: "Restaurant PIÙ" },
  { id: "casa-piu", label: "Casa PIÙ" },
] as const

type MaintenanceMode = "off" | "now" | "scheduled"

type MaintenancePhase = "off" | "now" | "scheduled-wait" | "scheduled-live" | "scheduled-ended"

type MaintenanceDocument = {
  mode?: MaintenanceMode | string | null
  enabled?: boolean | null
  scheduledStartAt?: string | null
  scheduledEndAt?: string | null
  updatedAt?: string | null
  updatedBy?: string | null
  deployLockReleased?: boolean | null
  deployLockId?: string | null
}

type MaintenanceLocalWindow = {
  startDate: string
  startTime: string
  endDate: string
  endTime: string
}

type MaintenanceState = {
  mode: MaintenanceMode
  live: boolean
  phase: MaintenancePhase
  statusLabel: "Desactivado" | "Activo" | "Programado"
  scheduledStartAt: string | null
  scheduledEndAt: string | null
  durationHours: number | null
  localWindow: MaintenanceLocalWindow | null
  updatedAt: string | null
  updatedBy: string | null
}

function readMaintenanceMode(raw: MaintenanceDocument): MaintenanceMode {
  if (raw.mode === "now" || raw.mode === "scheduled" || raw.mode === "off") return raw.mode
  return raw.enabled === true ? "now" : "off"
}

function isoWindowFromLocal(start: { date: string; time: string }, end: { date: string; time: string }) {
  const scheduledStartAt = instantInSantiago(start.date, start.time).toISOString()
  const scheduledEndAt = instantInSantiago(end.date, end.time).toISOString()
  if (Date.parse(scheduledStartAt) >= Date.parse(scheduledEndAt)) {
    throw new Error("invalid-window")
  }
  return { scheduledStartAt, scheduledEndAt }
}

function localWindowFromIso(startIso: string | null, endIso: string | null): MaintenanceLocalWindow | null {
  if (!startIso || !endIso) return null
  const start = santiagoParts(new Date(startIso))
  const end = santiagoParts(new Date(endIso))
  const startTime = `${String(Math.floor(start.minutes / 60)).padStart(2, "0")}:${String(start.minutes % 60).padStart(2, "0")}`
  const endTime = `${String(Math.floor(end.minutes / 60)).padStart(2, "0")}:${String(end.minutes % 60).padStart(2, "0")}`
  return { startDate: start.iso, startTime, endDate: end.iso, endTime }
}

function durationHoursBetween(startMs: number, endMs: number) {
  const hours = (endMs - startMs) / 3_600_000
  if (!Number.isFinite(hours) || hours <= 0) return null
  return Math.round(hours * 10) / 10
}

function resolveMaintenanceState(raw: MaintenanceDocument = {}, now?: Date): MaintenanceState {
  const at = now ?? new Date()
  const mode = readMaintenanceMode(raw)
  const scheduledStartAt = typeof raw.scheduledStartAt === "string" ? raw.scheduledStartAt : null
  const scheduledEndAt = typeof raw.scheduledEndAt === "string" ? raw.scheduledEndAt : null
  const startMs = scheduledStartAt ? Date.parse(scheduledStartAt) : null
  const endMs = scheduledEndAt ? Date.parse(scheduledEndAt) : null
  const nowMs = at.getTime()

  let live = false
  let phase: MaintenancePhase = "off"
  let statusLabel: MaintenanceState["statusLabel"] = "Desactivado"

  if (mode === "now") {
    live = true
    phase = "now"
    statusLabel = "Activo"
  } else if (mode === "scheduled" && startMs !== null && endMs !== null) {
    if (nowMs >= startMs && nowMs < endMs) {
      live = true
      phase = "scheduled-live"
      statusLabel = "Activo"
    } else if (nowMs < startMs) {
      phase = "scheduled-wait"
      statusLabel = "Programado"
    } else {
      phase = "scheduled-ended"
      statusLabel = "Desactivado"
    }
  }

  const durationHours = startMs !== null && endMs !== null ? durationHoursBetween(startMs, endMs) : null
  return {
    mode,
    live,
    phase,
    statusLabel,
    scheduledStartAt,
    scheduledEndAt,
    durationHours,
    localWindow: localWindowFromIso(scheduledStartAt, scheduledEndAt),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : null,
  }
}

function applyMaintenanceDeployLock(doc: MaintenanceDocument, lockId: string | null): MaintenanceDocument {
  if (!lockId || doc.deployLockId === lockId) return doc
  return { ...doc, mode: "now", enabled: true }
}

function formatSantiagoDateTime(iso: string) {
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: reservationConfig.timeZone,
  }).format(new Date(iso))
}

export {
  applyMaintenanceDeployLock,
  formatSantiagoDateTime,
  isoWindowFromLocal,
  maintenanceBranches,
  readMaintenanceMode,
  resolveMaintenanceState,
  reservationConfig as maintenanceTimeZoneConfig,
}
export type { MaintenanceDocument, MaintenanceLocalWindow, MaintenanceMode, MaintenancePhase, MaintenanceState }