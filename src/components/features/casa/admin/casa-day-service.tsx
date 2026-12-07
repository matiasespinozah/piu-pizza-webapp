"use client"

import { useEffect, useState } from "react"
import { ArrowLeft, CheckCheck, CircleCheck } from "lucide-react"

import { ReservationStatusBadge } from "@/components/features/reservations/reservation-status-badge"
import { Button } from "@/components/ui/button"
import { casaRequestHeader, casaRequestValue } from "@/lib/casa/session-policy"

const refreshMs = 20_000

const attentionLabel = {
  confirmed: "Por llegar",
  arrived: "En atención",
  completed: "Finalizada",
} as const

type Card = {
  id: string
  referenceCode: string
  status: "confirmed" | "arrived" | "completed"
  preferredTime: string
  partySize: number
  customerName: string
  notes: string
  tableLabel: string | null
  revision: number
}

type Board = {
  ready: boolean
  indexError: boolean
  arriving: Card[]
  serving: Card[]
  finished: Card[]
}

function CasaDayService({ initial, selectedId }: { initial: Board; selectedId?: string }) {
  const [board, setBoard] = useState(initial)
  const [selected, setSelected] = useState<string | null>(selectedId ?? null)
  const [message, setMessage] = useState("")
  const [offline, setOffline] = useState(false)
  const items = [...board.arriving, ...board.serving, ...board.finished]
  const current = items.find((item) => item.id === selected) ?? null

  useEffect(() => {
    let stopped = false
    let timer = 0
    async function pull() {
      if (document.hidden) return
      try {
        const response = await fetch("/admin/casa/desk?view=service", {
          cache: "no-store",
          headers: { [casaRequestHeader]: casaRequestValue },
        })
        if (response.status === 401) {
          setMessage("La sesión caducó. Vuelve a entrar.")
          return
        }
        if (!response.ok) return
        const body = (await response.json()) as { board?: Board }
        if (!stopped && body.board) {
          setBoard(body.board)
          setOffline(false)
        }
      } catch {
        if (!stopped) setOffline(true)
      }
    }
    timer = window.setInterval(() => void pull(), refreshMs)
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void pull()
    })
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [])

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-[1.7rem] leading-none font-extrabold tracking-tight text-olive">Atención de hoy</h1>
        <p className="text-sm text-olive-muted">Reservas confirmadas de este día.</p>
      </header>
      {offline ? <p className="rounded-2xl bg-status-waiting-soft px-3 py-2 text-sm text-status-waiting">Sin conexión. Se reintenta solo.</p> : null}
      {message ? <p className="rounded-2xl bg-status-closed-soft px-3 py-2 text-sm text-status-closed">{message}</p> : null}
      {!board.ready ? <p className="admin-card px-4 py-3 text-sm text-olive-strong">La recepción de reservas sigue desactivada.</p> : null}
      {board.indexError ? <p className="admin-card px-4 py-3 text-sm text-olive-strong">No se pudo leer el día. Espera un momento y vuelve a abrir.</p> : null}
      {current ? <Detail item={current} onBack={() => setSelected(null)} onDone={() => setSelected(null)} /> : <Lists board={board} onOpen={setSelected} />}
    </div>
  )
}

function Lists({ board, onOpen }: { board: Board; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-5">
      <Group title="Por llegar" items={board.arriving} empty="No hay reservas confirmadas por atender." onOpen={onOpen} />
      <Group title="En atención" items={board.serving} empty="Nadie en atención." onOpen={onOpen} />
      <Group title="Finalizadas" items={board.finished} empty="Todavía no hay atenciones finalizadas." onOpen={onOpen} />
    </div>
  )
}

function Group({ title, items, empty, onOpen }: { title: string; items: Card[]; empty: string; onOpen: (id: string) => void }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-heading text-base font-extrabold text-olive">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-olive-muted">{empty}</p> : null}
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(item.id)} className="admin-card flex w-full min-h-11 flex-col gap-1 px-3.5 py-3 text-left">
              <span className="flex items-center justify-between gap-2">
                <span className="font-heading text-lg font-extrabold text-olive">{item.preferredTime}</span>
                <ReservationStatusBadge status={item.status} label={attentionLabel[item.status]} />
              </span>
              <span className="truncate text-base font-semibold text-olive">{item.customerName}</span>
              <span className="text-sm text-olive-muted">
                {item.partySize} pers.{item.tableLabel ? ` · ${item.tableLabel}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Detail({ item, onBack, onDone }: { item: Card; onBack: () => void; onDone: () => void }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function run(action: "arrive" | "complete") {
    setPending(true)
    setError("")
    try {
      const response = await fetch(`/api/casa/admin/reservations/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", [casaRequestHeader]: casaRequestValue },
        body: JSON.stringify({ action, revision: item.revision, reason: "" }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null
        setError(body?.message || "No se pudo completar.")
        return
      }
      onDone()
    } catch {
      setError("No se pudo completar.")
    } finally {
      setPending(false)
    }
  }

  return (
    <article className="admin-card flex flex-col gap-4 px-3.5 py-4">
      <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-olive">
        <ArrowLeft aria-hidden className="size-4" />
        Volver
      </button>
      <p className="font-heading text-2xl font-extrabold text-olive">{item.preferredTime}</p>
      <h2 className="text-lg font-semibold text-olive">{item.customerName}</h2>
      <p className="text-sm text-olive-muted">
        {item.referenceCode} · {item.partySize} personas
      </p>
      {item.notes ? <p className="text-sm text-olive-strong">{item.notes}</p> : null}
      {error ? <p className="text-sm text-status-closed">{error}</p> : null}
      {item.status === "confirmed" ? (
        <Button type="button" className="h-12" disabled={pending} onClick={() => void run("arrive")}>
          <CheckCheck aria-hidden className="size-4" />
          Marcar llegada
        </Button>
      ) : null}
      {item.status === "arrived" ? (
        <Button type="button" className="h-12" disabled={pending} onClick={() => void run("complete")}>
          <CircleCheck aria-hidden className="size-4" />
          Finalizar atención
        </Button>
      ) : null}
    </article>
  )
}

export { CasaDayService }
export type { Board as CasaDayBoard }
