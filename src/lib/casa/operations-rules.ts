import { casaBranchSnapshot } from "@/lib/casa/state"
import { casaWeekdayOf, clockToMinutes } from "@/lib/casa/time"
import {
  capacityIsComplete,
  policiesAreComplete,
  windowInside,
  windowsOverlap,
  type CasaOperationalException,
  type CasaOperationsGraph,
  type CasaWeek,
  type CasaWindow,
} from "@/lib/casa/operations"

const casaOperationIssueCodes = [
  "table-zone",
  "inactive-zone-table",
  "combination-tables",
  "combination-zone",
  "combination-overlap",
  "windows",
  "exception-conflict",
  "exception-target",
  "block-target",
  "capacity",
] as const

type CasaOperationIssue = (typeof casaOperationIssueCodes)[number]

type CasaOperationsReadiness = "missing" | "incomplete" | "invalid" | "valid-disabled" | "prepared"

type CasaResolvedDay = {
  source: "week" | "exception"
  exceptionId: string | null
  closed: boolean
  service: CasaWindow[]
  reservations: CasaWindow[]
  offlineZoneIds: string[]
  offlineTableIds: string[]
  operationalCovers: number | null
  privateEvent: boolean
}

function casaPhysicalCovers(graph: CasaOperationsGraph) {
  const activeZones = new Set(graph.zones.filter((zone) => zone.data.status === "active").map((zone) => zone.id))
  const tables = new Map(graph.tables.map((table) => [table.id, table]))
  const claimed = new Set<string>()
  let physical = 0
  let online = 0

  for (const combination of graph.combinations) {
    if (!combination.data.active) continue
    const members = combination.data.tableIds.map((id) => tables.get(id))
    if (members.some((table) => !table)) continue
    const present = members.flatMap((table) => (table ? [table] : []))
    if (present.some((table) => !table.data.active || !activeZones.has(table.data.zoneId))) continue
    if ((combination.data.binding ?? "permanent") === "temporary") continue
    for (const id of combination.data.tableIds) claimed.add(id)
    const seats = present.reduce((sum, table) => sum + table.data.seatsMax, 0)
    physical += seats
    if (combination.data.onlineReservable && present.every((table) => table.data.onlineReservable && activeZones.has(table.data.zoneId))) {
      const zone = graph.zones.find((item) => item.id === combination.data.zoneId)
      if (zone?.data.onlineReservable) online += seats
    }
  }

  for (const table of graph.tables) {
    if (!table.data.active || !activeZones.has(table.data.zoneId) || claimed.has(table.id)) continue
    physical += table.data.seatsMax
    const zone = graph.zones.find((item) => item.id === table.data.zoneId)
    if (table.data.onlineReservable && zone?.data.onlineReservable) online += table.data.seatsMax
  }

  return { physical, online, claimedTableIds: [...claimed] }
}

function validateCasaOperations(graph: CasaOperationsGraph): CasaOperationIssue[] {
  const issues = new Set<CasaOperationIssue>()
  const zones = new Map(graph.zones.map((zone) => [zone.id, zone]))
  const tables = new Map(graph.tables.map((table) => [table.id, table]))
  const claimed = new Map<string, string>()

  for (const table of graph.tables) {
    const zone = zones.get(table.data.zoneId)
    if (!zone) issues.add("table-zone")
    else if (table.data.active && zone.data.status !== "active") issues.add("inactive-zone-table")
  }

  for (const combination of graph.combinations) {
    if (!combination.data.active) continue
    const members = combination.data.tableIds.map((id) => tables.get(id))
    if (members.some((table) => !table) || !zones.has(combination.data.zoneId)) {
      issues.add("combination-tables")
      continue
    }
    const present = members.flatMap((table) => (table ? [table] : []))
    if (present.some((table) => table.data.zoneId !== combination.data.zoneId || !table.data.combinable || !table.data.active)) {
      issues.add("combination-zone")
    }
    if ((combination.data.binding ?? "permanent") === "temporary") continue
    for (const id of combination.data.tableIds) {
      const owner = claimed.get(id)
      if (owner && owner !== combination.id) issues.add("combination-overlap")
      claimed.set(id, combination.id)
    }
  }

  const settings = graph.settings
  if (settings?.week && settings.policies.slotMinutes !== null) {
    const slot = settings.policies.slotMinutes
    for (const day of Object.values(settings.week)) {
      if (day.reservations.some((window) => (clockToMinutes(window.closesAt) - clockToMinutes(window.opensAt)) % slot !== 0)) {
        issues.add("windows")
      }
    }
  }

  const activeExceptions = new Map<string, string>()
  for (const exception of graph.exceptions) {
    if (!exception.data.active) continue
    const previous = activeExceptions.get(exception.data.date)
    if (previous && previous !== exception.id) issues.add("exception-conflict")
    activeExceptions.set(exception.data.date, exception.id)
    if (exception.data.zoneIds?.some((id) => !zones.has(id))) issues.add("exception-target")
    if (exception.data.tableIds?.some((id) => !tables.has(id))) issues.add("exception-target")
  }

  for (const block of graph.blocks) {
    if (!block.data.active) continue
    if (block.data.scope === "zone" && !zones.has(block.data.targetId ?? "")) issues.add("block-target")
    if (block.data.scope === "table" && !tables.has(block.data.targetId ?? "")) issues.add("block-target")
  }

  if (settings && capacityIsComplete(settings.capacity)) {
    const operational = settings.capacity.operationalCovers ?? 0
    const online = settings.capacity.onlineCovers ?? 0
    const walkIn = settings.capacity.walkInCovers ?? 0
    const covers = casaPhysicalCovers(graph)
    if (online + walkIn > operational || operational > covers.physical || online > covers.online) issues.add("capacity")
  }

  return [...issues]
}

function graphIsEmpty(graph: CasaOperationsGraph) {
  return (
    graph.settings === null &&
    graph.zones.length === 0 &&
    graph.tables.length === 0 &&
    graph.combinations.length === 0 &&
    graph.exceptions.length === 0 &&
    graph.blocks.length === 0
  )
}

function configurationIsComplete(graph: CasaOperationsGraph) {
  const settings = graph.settings
  if (!settings?.week || !policiesAreComplete(settings.policies) || !capacityIsComplete(settings.capacity)) return false
  const hasReservableWindow = Object.values(settings.week).some((day) => !day.closed && day.reservations.length > 0)
  const activeZone = graph.zones.some((zone) => zone.data.status === "active")
  const activeTable = graph.tables.some((table) => table.data.active)
  return hasReservableWindow && activeZone && activeTable
}

/**
 * `prepared` significa que la configuración alcanzaría para un motor futuro.
 * No enciende el local: si el registro dejara de estar apagado, el resultado pasa a `invalid`.
 */
function assessCasaOperations(graph: CasaOperationsGraph, branchDisabled = casaBranchSnapshot().status !== "active"): CasaOperationsReadiness {
  if (graphIsEmpty(graph)) return "missing"
  if (validateCasaOperations(graph).length > 0) return "invalid"
  if (!configurationIsComplete(graph) || !graph.settings) return "incomplete"
  if (!branchDisabled || graph.settings.onlineReservations !== false) return "invalid"
  if (graph.settings.availability === "off") return "valid-disabled"
  return "prepared"
}

function clipWindow(window: CasaWindow, endsAt: string): CasaWindow | null {
  if (window.opensAt >= endsAt) return null
  if (window.closesAt <= endsAt) return window
  return { opensAt: window.opensAt, closesAt: endsAt }
}

function applyException(day: CasaWeek[keyof CasaWeek], exception: CasaOperationalException): CasaResolvedDay {
  const base: CasaResolvedDay = {
    source: "exception",
    exceptionId: null,
    closed: day.closed,
    service: day.service.map((window) => ({ ...window })),
    reservations: day.reservations.map((window) => ({ ...window })),
    offlineZoneIds: [],
    offlineTableIds: [],
    operationalCovers: null,
    privateEvent: false,
  }
  if (exception.kind === "closed") return { ...base, closed: true, service: [], reservations: [] }
  if (exception.kind === "hours" && exception.service && exception.reservations) {
    return { ...base, closed: false, service: exception.service, reservations: exception.reservations }
  }
  if (exception.kind === "early-close" && exception.endsAt) {
    const service = base.service.flatMap((window) => {
      const next = clipWindow(window, exception.endsAt as string)
      return next ? [next] : []
    })
    const reservations = base.reservations.flatMap((window) => {
      const next = clipWindow(window, exception.endsAt as string)
      return next ? [next] : []
    })
    return { ...base, closed: service.length === 0, service, reservations }
  }
  if (exception.kind === "private") return { ...base, reservations: [], privateEvent: true }
  if (exception.kind === "zone") return { ...base, offlineZoneIds: [...(exception.zoneIds ?? [])] }
  if (exception.kind === "table") return { ...base, offlineTableIds: [...(exception.tableIds ?? [])] }
  if (exception.kind === "capacity") return { ...base, operationalCovers: exception.operationalCovers }
  return base
}

/** La excepción de esa fecha reemplaza el día. No escribe el horario semanal. */
function resolveCasaDay(isoDate: string, graph: CasaOperationsGraph): CasaResolvedDay | null {
  const week = graph.settings?.week
  if (!week) return null
  const day = week[casaWeekdayOf(isoDate)]
  const exception = graph.exceptions.find((item) => item.data.active && item.data.date === isoDate)
  if (!exception) {
    return {
      source: "week",
      exceptionId: null,
      closed: day.closed,
      service: day.service.map((window) => ({ ...window })),
      reservations: day.reservations.map((window) => ({ ...window })),
      offlineZoneIds: [],
      offlineTableIds: [],
      operationalCovers: null,
      privateEvent: false,
    }
  }
  const resolved = applyException(day, exception.data)
  if (windowsOverlap(resolved.service) || windowsOverlap(resolved.reservations)) return null
  if (resolved.reservations.some((window) => !windowInside(window, resolved.service))) return null
  return { ...resolved, exceptionId: exception.id }
}

export { assessCasaOperations, casaOperationIssueCodes, casaPhysicalCovers, resolveCasaDay, validateCasaOperations }
export type { CasaOperationIssue, CasaOperationsReadiness, CasaResolvedDay }
