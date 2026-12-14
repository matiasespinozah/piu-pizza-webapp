import { NextResponse } from "next/server"
import { z } from "zod"

import { maintenanceHostingArmed } from "@/lib/maintenance/config"
import { maintenanceDevPinHeader } from "@/lib/maintenance/dev-pin-header"
import { readStaffGate } from "@/server/auth/session"
import { readCasaSession } from "@/server/casa/authorization/session"
import { maintenanceOwnerSession } from "@/server/maintenance/access"
import { blockUnlessMaintenanceOwner } from "@/server/maintenance/http"
import { maintenanceDevPinConfigured, verifyMaintenanceDevPin } from "@/server/maintenance/dev-pin"
import { readMaintenanceSettings, saveMaintenanceSettings } from "@/server/maintenance/settings"

const noStore = { "Cache-Control": "no-store" }

const clock = z.string().regex(/^\d{2}:\d{2}$/)
const civilDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const windowPart = z.object({ date: civilDate, time: clock }).strict()

const bodySchema = z
  .discriminatedUnion("intent", [
    z.object({ intent: z.literal("verify-pin") }).strict(),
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

function devPinRejected(request: Request) {
  if (!maintenanceDevPinConfigured()) {
    return NextResponse.json(
      { ok: false, message: "Falta la clave de desarrollador en el servidor (PIU_MAINTENANCE_DEV_PIN)." },
      { status: 503, headers: noStore },
    )
  }
  if (!verifyMaintenanceDevPin(request.headers.get(maintenanceDevPinHeader))) {
    return NextResponse.json({ ok: false, message: "Clave incorrecta." }, { status: 403, headers: noStore })
  }
  return null
}

async function assertMaintenanceOperator() {
  if (!(await maintenanceOwnerSession())) {
    return NextResponse.json({ ok: false, message: "No tienes permiso para esto." }, { status: 403, headers: noStore })
  }
  return null
}

export async function GET(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const denied = await assertMaintenanceOperator()
  if (denied) return denied
  const settings = await readMaintenanceSettings()
  return NextResponse.json({ ok: true, ...settings }, { headers: noStore })
}

export async function POST(request: Request) {
  const blocked = await blockUnlessMaintenanceOwner(request)
  if (blocked) return blocked
  const denied = await assertMaintenanceOperator()
  if (denied) return denied
  const raw = await request.json().catch(() => null)
  const parsed = bodySchema.safeParse(raw)
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400, headers: noStore })
  const body = parsed.data

  if ("intent" in body && body.intent === "verify-pin") {
    const pinIssue = devPinRejected(request)
    if (pinIssue) return pinIssue
    return NextResponse.json({ ok: true }, { headers: noStore })
  }

  const pinIssue = devPinRejected(request)
  if (pinIssue) return pinIssue

  if (!maintenanceHostingArmed()) {
    return NextResponse.json({ ok: false, message: "El hosting no autoriza mantenimiento." }, { status: 409, headers: noStore })
  }

  try {
    const input =
      "intent" in body ? body : ({ intent: "toggle", enabled: body.enabled } as const)
    if (input.intent === "save" && input.mode === "scheduled" && (!input.start || !input.end)) {
      return NextResponse.json({ ok: false, message: "Falta el período programado." }, { status: 400, headers: noStore })
    }
    const gate = await readStaffGate()
    const casa = await readCasaSession()
    const uid = gate.status === 200 && gate.session ? gate.session.uid : casa?.uid
    if (!uid) return NextResponse.json({ ok: false }, { status: 403, headers: noStore })
    const saved = await saveMaintenanceSettings(uid, input)
    return NextResponse.json({ ok: true, ...saved }, { headers: noStore })
  } catch (error) {
    const message = error instanceof Error && error.message === "invalid-window" ? "El término debe ser posterior al inicio." : "No se pudo guardar."
    return NextResponse.json({ ok: false, message }, { status: 400, headers: noStore })
  }
}