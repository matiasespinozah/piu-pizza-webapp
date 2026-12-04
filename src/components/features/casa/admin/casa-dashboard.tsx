"use client"

import { useEffect, useState } from "react"
import { AlertCircle, CalendarCheck, Clock, Users } from "lucide-react"

import { AdminDashboard, alertItems, type Metric } from "@/components/features/admin/admin-dashboard"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"
import type { QuotaRow } from "@/lib/reservations/web-quota"

type Item = { id: string; date: string; time: string; partySize: number; status: string; name: string; zoneName: string }

function CasaDashboard({ today, measure }: { today: string; measure: boolean }) {
  const [items, setItems] = useState<Item[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let gone = false
    fetch("/admin/casa/desk?view=home", { headers: { [casaRequestHeader]: casaRequestValue } })
      .then(async (response) => {
        const body = (await response.json()) as { ok?: boolean; items?: Item[] }
        if (!response.ok || !body.ok) throw new Error("empty")
        if (!gone) {
          setItems(body.items ?? [])
          setReady(true)
        }
      })
      .catch(() => {
        if (!gone) setReady(false)
      })
    return () => {
      gone = true
    }
  }, [])

  const confirmedToday = items.filter((item) => item.date === today && item.status === "confirmed")
  const pending = items.filter((item) => item.status === "pending" || item.status === "reschedule_requested")
  const upcoming = items.filter((item) => item.status === "confirmed" && item.date >= today)
  const metrics: Metric[] = [
    { title: "Reservas de hoy", value: ready ? confirmedToday.length : null, icon: CalendarCheck, href: "/casa-admin/reservas?view=today" },
    { title: "Solicitudes pendientes", value: ready ? pending.length : null, icon: Clock, href: "/casa-admin/reservas?view=pending" },
    { title: "Reservas confirmadas", value: ready ? upcoming.length : null, icon: Users, href: "/casa-admin/reservas?view=upcoming" },
    { title: "Requieren atención", value: ready ? items.filter((item) => item.status === "pending" || item.status === "reschedule_requested").length : null, icon: AlertCircle, href: "/casa-admin/reservas?view=attention" },
  ]
  const rows = chartRows(confirmedToday)
  const alerts = ready ? alertItems({ paused: false, closed: false, full: false, pending: pending.length }) : []

  return (
    <AdminDashboard
      today={today}
      ready={ready}
      metrics={metrics}
      upcoming={upcoming.slice(0, 3).map((item) => ({
        id: item.id,
        referenceCode: item.id,
        status: "confirmed",
        date: item.date,
        preferredTime: item.time,
        partySize: item.partySize,
        preferredZone: "salon",
        zoneLabel: item.zoneName,
        customerName: item.name,
        customerEmail: null,
        createdAt: item.date,
        revision: 0,
      }))}
      alerts={alerts}
      rows={rows}
      closed={false}
      measure={measure}
      root="/casa-admin"
    />
  )
}

function chartRows(items: Item[]): QuotaRow[] | null {
  if (items.length === 0) return null
  const byHour = new Map<string, number>()
  for (const item of items) {
    const hour = item.time.slice(0, 2)
    if (!/^\d{2}$/.test(hour)) continue
    byHour.set(hour, (byHour.get(hour) ?? 0) + item.partySize)
  }
  const peak = Math.max(1, ...byHour.values())
  return [...byHour.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([hour, used]) => ({
      time: `${hour}:00`,
      salon: { used, web: peak },
      terrace: { used: 0, web: 0 },
      people: { salon: used, terrace: 0 },
    }))
}

export { CasaDashboard }
