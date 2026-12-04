import type { Metadata } from "next"

import { CasaDisponibilidadBoard } from "@/components/features/casa/admin/casa-disponibilidad-board"
import { santiagoParts } from "@/lib/casa/time"
import { requireCasaSection } from "@/server/casa/authorization/panel"

export const instant = false

export const metadata: Metadata = { title: "Disponibilidad", robots: { index: false, follow: false } }

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined
}

export default async function CasaDisponibilidadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCasaSection("disponibilidad")
  const params = await searchParams
  return <CasaDisponibilidadBoard today={santiagoParts(new Date()).iso} date={one(params.date) ?? ""} zone={one(params.zone) ?? "all"} />
}
