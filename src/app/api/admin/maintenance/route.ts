import { NextResponse } from "next/server"
import { z } from "zod"

import { maintenanceHostingArmed } from "@/lib/maintenance/config"
import { assertStaff } from "@/server/auth/authorization"
import { readStaffGate } from "@/server/auth/session"
import { readMaintenanceSettings, saveMaintenanceSettings } from "@/server/maintenance/settings"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"

const noStore = { "Cache-Control": "no-store" }

const clock = z.string().regex(/^\d{2}:\d{2}$/)
const civilDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const windowPart = z.object({ date: civilDate, time: clock }).strict()

const bodySchema = z
  .discriminatedUnion("intent", [
    z.object({ intent: z.literal("cancel") }).strict(),
    z.object({ intent: z.literal("extend"), extendHours: z.number().int().min(1).max(72) }).strict(),
    z
      .object({
        intent: z.literal("save"),
        mode: z.enum(["off", "now", "scheduled"]),
        start: windowPart.optional(),
        end: windowPart.optional(),
      })
      .strict(),
    z.object({ intent: z.literal("toggle"), enabled: z.boolean() }).strict(),
  ])
  .or(z.object({ enabled: z.boolean() }).strict())

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const settings = await readMaintenanceSettings()
  return NextResponse.json({ ok: true, ...settings }, { headers: noStore })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const gate = await readStaffGate()
  if (gate.status !== 200) return NextResponse.json({ ok: false }, { status: gate.status, headers: noStore })
  assertStaff(gate.session, ["superadmin"])
  if (!maintenanceHostingArmed()) {
    return NextResponse.json({ ok: false, message: "El hosting no autoriza mantenimiento." }, { status: 409, headers: noStore })
  }
  const raw = await request.json().catch(() => null)
  const parsed = bodySchema.safeParse(raw)
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400, headers: noStore })
  const body = parsed.data
  try {
    const input =
      "intent" in body
        ? body
        : ({ intent: "toggle", enabled: body.enabled } as const)
    if (input.intent === "save" && input.mode === "scheduled" && (!input.start || !input.end)) {
      return NextResponse.json({ ok: false, message: "Falta el período programado." }, { status: 400, headers: noStore })
    }
    const saved = await saveMaintenanceSettings(gate.session.uid, input)
    return NextResponse.json({ ok: true, ...saved }, { headers: noStore })
  } catch (error) {
    const message = error instanceof Error && error.message === "invalid-window" ? "El término debe ser posterior al inicio." : "No se pudo guardar."
    return NextResponse.json({ ok: false, message }, { status: 400, headers: noStore })
  }
}