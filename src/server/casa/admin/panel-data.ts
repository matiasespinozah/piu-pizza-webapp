import "server-only"

import { cache } from "react"

import type { CasaGraph, CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"
import { readCasaDesk } from "@/server/casa/admin/desk"
import type { OperationRules } from "@/lib/reservations/operations"

const loadCasaDeskPage = cache(async (actor: unknown, view: string, cursor: string | null = null) => {
  return readCasaDesk(actor, view, cursor)
})

function listPayload(data: Awaited<ReturnType<typeof readCasaDesk>>) {
  if ("items" in data && Array.isArray(data.items)) {
    return { items: data.items as CasaReservationItem[], nextCursor: data.nextCursor ?? null }
  }
  return { items: [] as CasaReservationItem[], nextCursor: null }
}

function graphPayload(data: Awaited<ReturnType<typeof readCasaDesk>>) {
  if ("operations" in data && data.operations?.graph) return data.operations.graph as CasaGraph
  return null
}

function floorPayload(data: Awaited<ReturnType<typeof readCasaDesk>>) {
  if ("floor" in data && data.floor?.rules) {
    return data.floor as { rules: OperationRules; confirmedCount: number }
  }
  return null
}

async function loadCasaHomeDesk(actor: unknown) {
  return listPayload(await loadCasaDeskPage(actor, "home"))
}

async function loadCasaReservationsDesk(actor: unknown, cursor: string | null = null) {
  return listPayload(await loadCasaDeskPage(actor, "reservations", cursor))
}

async function loadCasaFloorDesk(actor: unknown) {
  const data = await loadCasaDeskPage(actor, "floor")
  return { graph: graphPayload(data), floor: floorPayload(data) }
}

export { loadCasaFloorDesk, loadCasaHomeDesk, loadCasaReservationsDesk }