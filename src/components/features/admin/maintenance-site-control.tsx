"use client"

import { useMemo, useState } from "react"
import { Globe, Store } from "lucide-react"

import { maintenanceBranches, maintenanceTimeZoneConfig } from "@/lib/maintenance/schedule"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
import { Text } from "@/components/ui/typography"
import { todayIsoInSantiago } from "@/lib/reservations/schedule"

type MaintenanceSnapshot = {
  armed: boolean
  live: boolean
  mode: "off" | "now" | "scheduled"
  statusLabel: "Desactivado" | "Activo" | "Programado"
  phase: string
  scheduledStartAt: string | null
  scheduledEndAt: string | null
  durationHours: number | null
  localWindow: {
    startDate: string
    startTime: string
    endDate: string
    endTime: string
  } | null
  updatedAt: string | null
}

type MaintenanceMode = "off" | "now" | "scheduled"

function formatRange(startAt: string | null, endAt: string | null) {
  if (!startAt || !endAt) return null
  const fmt = new Intl.DateTimeFormat("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: maintenanceTimeZoneConfig.timeZone,
  })
  return `${fmt.format(new Date(startAt))} → ${fmt.format(new Date(endAt))}`
}

function durationFromFields(startDate: string, startTime: string, endDate: string, endTime: string) {
  if (!startDate || !endDate || !startTime || !endTime) return null
  const start = Date.parse(`${startDate}T${startTime}:00`)
  const end = Date.parse(`${endDate}T${endTime}:00`)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  return Math.round(((end - start) / 3_600_000) * 10) / 10
}

function MaintenanceSiteControl({ armed, snapshot }: { armed: boolean; snapshot: MaintenanceSnapshot }) {
  const initialWindow = snapshot.localWindow ?? {
    startDate: todayIsoInSantiago(),
    startTime: "00:00",
    endDate: todayIsoInSantiago(),
    endTime: "03:00",
  }
  const [mode, setMode] = useState<MaintenanceMode>(snapshot.mode === "scheduled" ? "scheduled" : snapshot.mode === "now" ? "now" : "off")
  const [startDate, setStartDate] = useState(initialWindow.startDate)
  const [startTime, setStartTime] = useState(initialWindow.startTime)
  const [endDate, setEndDate] = useState(initialWindow.endDate)
  const [endTime, setEndTime] = useState(initialWindow.endTime)
  const [status, setStatus] = useState(snapshot)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  const durationLabel = useMemo(() => {
    if (mode !== "scheduled") return null
    const hours = durationFromFields(startDate, startTime, endDate, endTime) ?? status.durationHours
    return hours ? `${hours} horas` : null
  }, [endDate, endTime, mode, startDate, startTime, status.durationHours])

  async function callApi(body: Record<string, unknown>) {
    setPending(true)
    setError("")
    try {
      const response = await fetch("/api/admin/maintenance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
      const payload = (await response.json().catch(() => null)) as (MaintenanceSnapshot & { ok?: boolean; message?: string }) | null
      if (!response.ok || !payload?.ok) {
        setError(payload?.message ?? "No se pudo guardar la configuración.")
        return
      }
      const next = payload
      setStatus({
        armed,
        live: next.live,
        mode: next.mode,
        statusLabel: next.statusLabel,
        phase: next.phase,
        scheduledStartAt: next.scheduledStartAt,
        scheduledEndAt: next.scheduledEndAt,
        durationHours: next.durationHours,
        localWindow: next.localWindow,
        updatedAt: next.updatedAt,
      })
      if (next.localWindow) {
        setStartDate(next.localWindow.startDate)
        setStartTime(next.localWindow.startTime)
        setEndDate(next.localWindow.endDate)
        setEndTime(next.localWindow.endTime)
      }
      setMode(next.mode === "scheduled" ? "scheduled" : next.mode === "now" ? "now" : "off")
    } catch {
      setError("No se pudo guardar la configuración.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="admin-sheet rounded-2xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-extrabold text-olive">Modo de mantenimiento</h2>
          <Text tone="muted" className="mt-1">
            Configuración global de PIÙ
          </Text>
        </div>
        <Badge variant={status.live ? "solid" : status.statusLabel === "Programado" ? "soft" : "outline"}>{status.statusLabel}</Badge>
      </div>
      <Text tone="muted" className="mt-3">
        Solo el propietario con sesión vigente puede navegar durante el mantenimiento. Los procesos programados con secreto siguen operativos.
      </Text>
      {!armed ? (
        <p className="mt-4 text-sm font-semibold text-terracotta">El hosting no tiene autorizado el mantenimiento (`PIU_MAINTENANCE_MODE=on`).</p>
      ) : (
        <>
          <div className="mt-4 rounded-xl border border-olive-line bg-surface-raised p-3 text-sm text-olive-strong">
            <p className="font-semibold text-olive">Estado actual</p>
            <p className="mt-1">{status.live ? "El sitio está en mantenimiento." : "El sitio está disponible para visitantes."}</p>
            {status.scheduledStartAt && status.scheduledEndAt ? (
              <p className="mt-2 text-olive-muted">Próxima ventana: {formatRange(status.scheduledStartAt, status.scheduledEndAt)}</p>
            ) : null}
          </div>

          <RadioGroup value={mode} onValueChange={(value) => setMode(value as MaintenanceMode)} className="mt-4" disabled={pending}>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-olive-line px-3 text-sm font-semibold text-olive">
              <RadioGroupItem value="off" />
              Desactivado
            </label>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-olive-line px-3 text-sm font-semibold text-olive">
              <RadioGroupItem value="now" />
              Activar inmediatamente
            </label>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-olive-line px-3 text-sm font-semibold text-olive">
              <RadioGroupItem value="scheduled" />
              Programar mantenimiento
            </label>
          </RadioGroup>

          {mode === "scheduled" ? (
            <div className="mt-4 space-y-4">
              <Field>
                <FieldLabel>Inicio del mantenimiento</FieldLabel>
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} disabled={pending} />
                  <Input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} disabled={pending} />
                </div>
              </Field>
              <Field>
                <FieldLabel>Término del mantenimiento</FieldLabel>
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} disabled={pending} />
                  <Input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} disabled={pending} />
                </div>
              </Field>
              <p className="flex items-center gap-2 text-sm text-olive-muted">
                <Globe className="size-4 shrink-0" aria-hidden />
                Zona horaria: {maintenanceTimeZoneConfig.timeZone}
              </p>
              {durationLabel ? (
                <div className="flex items-center justify-between border-t border-olive-line pt-3 text-sm font-semibold text-olive">
                  <span>Duración programada</span>
                  <span>{durationLabel}</span>
                </div>
              ) : null}
            </div>
          ) : null}

          <Separator className="my-4" />
          <ul className="space-y-2">
            {maintenanceBranches.map((branch) => (
              <li key={branch.id} className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold text-olive">
                <span className="inline-flex items-center gap-2">
                  <Store className="size-4 text-olive-muted" aria-hidden />
                  {branch.label}
                </span>
                <span className="text-olive-muted">Incluido</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-col gap-2">
            <Button type="button" className="min-h-11 w-full" disabled={pending || !armed} onClick={() => void callApi({ intent: "save", mode, start: { date: startDate, time: startTime }, end: { date: endDate, time: endTime } })}>
              Guardar configuración
            </Button>
            {status.mode === "scheduled" || status.phase.startsWith("scheduled") ? (
              <Button type="button" variant="secondary" className="min-h-11 w-full" disabled={pending} onClick={() => void callApi({ intent: "cancel" })}>
                Cancelar programación
              </Button>
            ) : null}
            {status.scheduledEndAt ? (
              <Button type="button" variant="secondary" className="min-h-11 w-full" disabled={pending} onClick={() => void callApi({ intent: "extend", extendHours: 1 })}>
                Extender 1 hora
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              className="min-h-11 w-full"
              disabled={pending}
              onClick={() => void callApi({ intent: "toggle", enabled: !status.live })}
            >
              {status.live ? "Desactivar ahora" : "Activar ahora"}
            </Button>
          </div>
        </>
      )}
      {status.updatedAt ? <p className="mt-3 text-xs text-olive-muted">Última actualización: {status.updatedAt}</p> : null}
      {error ? <p className="mt-3 text-sm font-semibold text-terracotta">{error}</p> : null}
    </section>
  )
}

export { MaintenanceSiteControl }