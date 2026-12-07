import "server-only"

import { cache } from "react"

import type { CasaGraph, CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"
import { readCasaDesk } from "@/server/casa/admin/desk"
import { casaReservationWritesEnabled } from "@/lib/casa/reservations/writes"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { readCasaDayDemand, readCasaFloor } from "@/server/casa/operations/restaurant-rules"

const loadCasaDeskPage = cache(async (actor: unknown, view: string, cursor: string | null = null, serviceDate: string | null = null) => {
  return readCasaDesk(actor, view, cursor, serviceDate)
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

type CasaFloorSnapshot = NonNullable<Awaited<ReturnType<typeof readCasaFloor>>>

function floorPayload(data: Awaited<ReturnType<typeof readCasaDesk>>): CasaFloorSnapshot | null {
  if ("floor" in data && data.floor?.rules) {
    return data.floor as CasaFloorSnapshot
  }
  return null
}

async function loadCasaHomeDesk(actor: unknown) {
  return listPayload(await loadCasaDeskPage(actor, "home"))
}

async function loadCasaReservationsDesk(actor: unknown, cursor: string | null = null) {
  return listPayload(await loadCasaDeskPage(actor, "reservations", cursor))
}

async function loadCasaFloorDesk(actor: unknown, serviceDate: string | null = null) {
  const data = await loadCasaDeskPage(actor, "floor", null, serviceDate)
  return { graph: graphPayload(data), floor: floorPayload(data) }
}

async function loadCasaReceptionFloor(actor: unknown, serviceDate: string) {
  if (!casaReservationWritesEnabled()) return null
  const session = await casaParityStaffSession(actor, "settings.policies")
  return readCasaFloor(session, serviceDate).catch(() => null)
}

async function loadCasaHomeQuota(actor: unknown, today: string) {
  if (!casaReservationWritesEnabled()) return { floor: null as CasaFloorSnapshot | null, demand: null as Awaited<ReturnType<typeof readCasaDayDemand>> | null }
  const session = await casaParityStaffSession(actor, "settings.policies")
  const floor = await readCasaFloor(session, today).catch(() => null)
  if (!floor) return { floor: null, demand: null }
  const demand = await readCasaDayDemand(session, today).catch(() => null)
  return { floor, demand }
}

export { loadCasaFloorDesk, loadCasaHomeDesk, loadCasaHomeQuota, loadCasaReceptionFloor, loadCasaReservationsDesk }
export type { CasaFloorSnapshot }