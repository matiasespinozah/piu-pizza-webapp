import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import type { PublicNotices } from "@/lib/reservations/operations"

type DeskBody = {
  ok?: boolean
  items?: CasaReservationItem[]
  nextCursor?: string | null
  operations?: { graph: CasaGraph }
  floor?: { rules?: { maxParty?: { salon: number } }; confirmedCount?: number } | null
}

type CasaReservationItem = {
  id: string
  publicCode: string
  date: string
  time: string
  partySize: number
  zoneId: string
  zoneName: string
  status: string
  name: string
  phone: string
  notes: string
  tableIds: string[]
  proposedDate: string
  proposedTime: string
  createdAt?: string
  revision?: number
  internalNotes?: string
  events?: { type: string; at: string }[]
  tableLabel?: string
}

type CasaDay = {
  closed: boolean
  service: { opensAt: string; closesAt: string }[]
  reservations: { opensAt: string; closesAt: string }[]
}

type CasaGraph = {
  zones: { id: string; data: { name: string; status: string } }[]
  tables: { id: string; data: { label: string; zoneId: string; seatsMax: number; active: boolean } }[]
  combinations: { id: string; data: { label: string; tableIds: string[] } }[]
  blocks: { id: string; data: { date: string; reason: string; scope: string } }[]
  exceptions: { id: string; data: { date: string; kind: string; note: string } }[]
  settings: {
    week: Record<string, CasaDay> | null
    policies: {
      durationMinutes: number | null
      minLeadMinutes: number | null
      maxLeadDays: number | null
      minParty: number | null
      maxParty: number | null
      slotMinutes: number | null
    }
    capacity: { operationalCovers: number | null; onlineCovers: number | null; walkInCovers: number | null }
    notices?: PublicNotices
  } | null
}

async function loadCasaDesk(view: string, cursor = "", serviceDate = "") {
  const params = new URLSearchParams({ view })
  if (cursor) params.set("cursor", cursor)
  if (serviceDate && /^\d{4}-\d{2}-\d{2}$/.test(serviceDate)) params.set("serviceDate", serviceDate)
  const response = await fetch(`/admin/casa/desk?${params.toString()}`, { headers: { [casaRequestHeader]: casaRequestValue } })
  const body = (await response.json()) as DeskBody
  if (!response.ok || !body.ok) throw new Error(response.status === 403 ? "No tienes permiso para esta consulta." : "No se pudo cargar.")
  return body
}

async function sendCasaDesk(payload: Record<string, unknown>) {
  const response = await fetch("/admin/casa/desk", {
    method: "POST",
    headers: { "content-type": "application/json", [casaRequestHeader]: casaRequestValue },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    if (response.status === 403) throw new Error("No tienes permiso para esta acción.")
    if (response.status === 409) throw new Error("El dato cambió. Vuelve a intentar.")
    throw new Error(body?.message || "La operación no se pudo guardar.")
  }
}

export { loadCasaDesk, sendCasaDesk }
export type { CasaDay, CasaGraph, CasaReservationItem }
