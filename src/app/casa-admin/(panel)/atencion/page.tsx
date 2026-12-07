import type { Metadata } from "next"

import { CasaDayService } from "@/components/features/casa/admin/casa-day-service"
import { requireCasaSection } from "@/server/casa/authorization/panel"
import { readCasaSession } from "@/server/casa/authorization/session"
import { casaParityStaffSession } from "@/server/casa/admin/parity-session"
import { listCasaServiceBoard } from "@/server/casa/reservations/parity-service"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"

export const instant = false

export const metadata: Metadata = { title: "Atención", robots: { index: false, follow: false } }

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined
}

const empty = { ready: false, indexError: false, arriving: [], serving: [], finished: [] }

export default async function CasaAtencionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCasaSection("atencion")
  const params = await searchParams
  const identity = await readCasaSession()
  const session = identity ? await casaParityStaffSession(identity).catch(() => null) : null
  const board = session ? await listCasaServiceBoard(session).catch(() => ({ ...empty, today: todayIsoInSantiago(), indexError: true, ready: true })) : { ...empty, today: todayIsoInSantiago() }
  return <CasaDayService initial={board} selectedId={one(params.id)} />
}
