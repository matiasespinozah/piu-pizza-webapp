"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, CheckCheck, CircleCheck, UtensilsCrossed } from "lucide-react"

import { ReservationStatusBadge } from "@/components/features/reservations/reservation-status-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { loadCasaDesk, sendCasaDesk, type CasaGraph, type CasaReservationItem } from "@/components/features/casa/admin/casa-desk-client"

const refreshMs = 20_000

const attentionLabel = {
  confirmed: "Por llegar",
  arrived: "En atención",
  completed: "Finalizada",
} as const

type CasaServiceItem = {
  id: string
  referenceCode: string
  status: "confirmed" | "arrived" | "completed"
  preferredTime: string
  partySize: number
  zoneName: string
  customerName: string
  notes: string
  tableLabel: string | null
  tableIds: string[]
}

type CasaServiceBoard = {
  ready: boolean
  arriving: CasaServiceItem[]
  serving: CasaServiceItem[]
  finished: CasaServiceItem[]
}

function toServiceItem(item: CasaReservationItem, tables: CasaGraph["tables"], parityReservations: boolean): CasaServiceItem | null {
  if (item.status !== "confirmed" && item.status !== "arrived" && item.status !== "completed") return null
  const tableLabel = parityReservations
    ? item.tableLabel?.trim() || null
    : item.tableIds[0]
      ? (tables.find((table) => table.id === item.tableIds[0])?.data.label ?? null)
      : null
  return {
    id: item.id,
    referenceCode: item.publicCode,
    status: item.status,
    preferredTime: item.time,
    partySize: item.partySize,
    zoneName: parityReservations ? "" : item.zoneName || "Sin zona",
    customerName: item.name,
    notes: item.notes,
    tableLabel,
    tableIds: item.tableIds,
  }
}

function buildBoard(items: CasaReservationItem[], today: string, tables: CasaGraph["tables"], parityReservations: boolean): CasaServiceBoard {
  const todayItems = items
    .filter((item) => item.date === today)
    .map((item) => toServiceItem(item, tables, parityReservations))
    .filter((item): item is CasaServiceItem => item !== null)
  return {
    ready: true,
    arriving: todayItems.filter((item) => item.status === "confirmed"),
    serving: todayItems.filter((item) => item.status === "arrived"),
    finished: todayItems.filter((item) => item.status === "completed"),
  }
}

function CasaServiceBoard({ today, selectedId, parityReservations = false }: { today: string; selectedId?: string; parityReservations?: boolean }) {
  const [board, setBoard] = useState<CasaServiceBoard | null>(null)
  const [graph, setGraph] = useState<CasaGraph | null>(null)
  const [selected, setSelected] = useState<string | null>(selectedId ?? null)
  const [message, setMessage] = useState("")
  const [offline, setOffline] = useState(false)

  const items = useMemo(() => (board ? [...board.arriving, ...board.serving, ...board.finished] : []), [board])
  const current = items.find((item) => item.id === selected) ?? null

  async function pull() {
    if (document.hidden) return
    try {
      const [service, floor] = await Promise.all([loadCasaDesk("service"), loadCasaDesk("floor").catch(() => null)])
      setBoard(buildBoard(service.items ?? [], today, floor?.operations?.graph?.tables ?? [], parityReservations))
      setGraph(floor?.operations?.graph ?? null)
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }

  useEffect(() => {
    let stopped = false
    let timer = 0
    Promise.all([loadCasaDesk("service"), loadCasaDesk("floor").catch(() => null)])
      .then(([service, floor]) => {
        if (stopped) return
        setBoard(buildBoard(service.items ?? [], today, floor?.operations?.graph?.tables ?? [], parityReservations))
        setGraph(floor?.operations?.graph ?? null)
        setOffline(false)
      })
      .catch(() => {
        if (!stopped) setOffline(true)
      })
    function tick() {
      if (stopped || document.hidden) return
      void pull()
    }
    timer = window.setInterval(tick, refreshMs)
    document.addEventListener("visibilitychange", tick)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", tick)
    }
  }, [parityReservations, today])

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-[1.7rem] leading-none font-extrabold tracking-tight text-olive">Atención de hoy</h1>
        <p className="text-sm text-olive-muted">Reservas confirmadas de este día.</p>
      </header>
      {offline ? <p className="rounded-2xl bg-status-waiting-soft px-3 py-2 text-sm text-status-waiting">Sin conexión. Se reintenta solo.</p> : null}
      {message ? <p className="rounded-2xl bg-status-closed-soft px-3 py-2 text-sm text-status-closed">{message}</p> : null}
      {!board ? <p className="admin-card px-4 py-3 text-sm text-olive-strong">Cargando atención de Casa…</p> : null}
      {board && !board.ready ? <p className="admin-card px-4 py-3 text-sm text-olive-strong">La recepción de reservas sigue desactivada.</p> : null}
      {current && board ? (
        <CasaServiceDetail
          item={current}
          tables={graph?.tables ?? []}
          parityReservations={parityReservations}
          onBack={() => {
            setSelected(null)
            setMessage("")
          }}
          onMessage={setMessage}
          onDone={() => {
            void Promise.all([loadCasaDesk("service"), loadCasaDesk("floor").catch(() => null)]).then(([service, floor]) => {
              setBoard(buildBoard(service.items ?? [], today, floor?.operations?.graph?.tables ?? [], parityReservations))
              setGraph(floor?.operations?.graph ?? null)
            })
          }}
        />
      ) : board ? (
        <CasaServiceLists board={board} parityReservations={parityReservations} onOpen={setSelected} />
      ) : null}
    </div>
  )
}

function CasaServiceLists({
  board,
  parityReservations,
  onOpen,
}: {
  board: CasaServiceBoard
  parityReservations: boolean
  onOpen: (id: string) => void
}) {
  const quiet = board.arriving.length === 0 && board.serving.length === 0
  return (
    <div className="flex flex-col gap-5">
      <CasaServiceGroup title="Por llegar" items={board.arriving} parityReservations={parityReservations} empty={quiet ? "No hay reservas confirmadas por atender." : "Nadie por llegar."} onOpen={onOpen} />
      <CasaServiceGroup title="En atención" items={board.serving} parityReservations={parityReservations} empty="Nadie en atención." onOpen={onOpen} />
      <details className="admin-card px-3.5 py-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-heading text-base font-extrabold text-olive">
          Finalizadas
          <span className="text-sm font-semibold text-olive-muted">{board.finished.length}</span>
        </summary>
        <div className="mt-2">
          <CasaServiceGroup title="" items={board.finished} parityReservations={parityReservations} empty="Todavía no hay atenciones finalizadas." onOpen={onOpen} />
        </div>
      </details>
    </div>
  )
}

function CasaServiceGroup({
  title,
  items,
  empty,
  onOpen,
  parityReservations,
}: {
  title: string
  items: CasaServiceItem[]
  empty: string
  onOpen: (id: string) => void
  parityReservations: boolean
}) {
  return (
    <section className="flex flex-col gap-2">
      {title ? <h2 className="font-heading text-base font-extrabold text-olive">{title}</h2> : null}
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
                {item.partySize} pers.
                {item.tableLabel ? ` · ${item.tableLabel}` : parityReservations ? null : " · Sin mesa"}
                {!parityReservations ? ` · ${item.zoneName}` : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function CasaServiceDetail({
  item,
  tables,
  parityReservations,
  onBack,
  onDone,
  onMessage,
}: {
  item: CasaServiceItem
  tables: CasaGraph["tables"]
  parityReservations: boolean
  onBack: () => void
  onDone: () => void
  onMessage: (text: string) => void
}) {
  const [pending, setPending] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [finishOpen, setFinishOpen] = useState(false)
  const [choice, setChoice] = useState("")
  const [labelDraft, setLabelDraft] = useState(item.tableLabel ?? "")
  const [localMessage, setLocalMessage] = useState("")

  const choices = tables.filter((table) => table.data.active)

  async function run(action: "arrive" | "assign" | "complete", tableId?: string, tableLabel?: string) {
    if (pending) return
    setPending(true)
    setLocalMessage("")
    try {
      if (action === "arrive") await sendCasaDesk({ action: "arrive", id: item.id })
      if (action === "complete") await sendCasaDesk({ action: "complete", id: item.id })
      if (action === "assign") {
        if (parityReservations && tableLabel?.trim()) await sendCasaDesk({ action: "assign", id: item.id, tableLabel: tableLabel.trim() })
        else if (tableId) await sendCasaDesk({ action: "assign", id: item.id, tableIds: [tableId] })
      }
      setAssignOpen(false)
      setFinishOpen(false)
      onMessage(
        action === "arrive" ? "Quedó marcada la llegada." : action === "complete" ? "La atención quedó finalizada." : "La etiqueta quedó guardada.",
      )
      onDone()
      if (action === "complete") onBack()
    } catch (caught) {
      setLocalMessage(caught instanceof Error ? caught.message : "No se pudo completar. Revisa el estado y vuelve a intentar.")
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
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-heading text-2xl font-extrabold text-olive">{item.preferredTime}</p>
          <h2 className="truncate text-lg font-semibold text-olive">{item.customerName}</h2>
          <p className="text-sm text-olive-muted">{item.referenceCode}</p>
        </div>
        <ReservationStatusBadge status={item.status} label={attentionLabel[item.status]} size="md" />
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-olive-muted">Personas</dt>
          <dd className="font-semibold text-olive">{item.partySize}</dd>
        </div>
        {!parityReservations ? (
          <div>
            <dt className="text-olive-muted">Zona</dt>
            <dd className="font-semibold text-olive">{item.zoneName}</dd>
          </div>
        ) : null}
        {item.tableLabel ? (
          <div className={parityReservations ? "col-span-2" : "col-span-2"}>
            <dt className="text-olive-muted">{parityReservations ? "Etiqueta" : "Mesa"}</dt>
            <dd className="font-semibold text-olive">{item.tableLabel}</dd>
          </div>
        ) : null}
      </dl>
      {item.notes ? (
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-olive-muted uppercase">Observaciones del cliente</h3>
          <p className="mt-1 text-sm text-olive-strong">{item.notes}</p>
        </section>
      ) : null}
      {localMessage ? <p className="text-sm text-status-closed">{localMessage}</p> : null}
      <div className="flex flex-col gap-2">
        {item.status === "confirmed" ? (
          <Button type="button" className="h-12" disabled={pending} onClick={() => void run("arrive")}>
            <CheckCheck aria-hidden className="size-4" />
            Marcar llegada
          </Button>
        ) : null}
        {item.status === "confirmed" || item.status === "arrived" ? (
          <Button type="button" variant="secondary" className="h-12" disabled={pending} onClick={() => setAssignOpen(true)}>
            <UtensilsCrossed aria-hidden className="size-4" />
            {parityReservations ? "Etiqueta opcional" : "Asignar mesa"}
          </Button>
        ) : null}
        {item.status === "arrived" ? (
          <Button type="button" className="h-12" disabled={pending} onClick={() => setFinishOpen(true)}>
            <CircleCheck aria-hidden className="size-4" />
            Finalizar atención
          </Button>
        ) : null}
      </div>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-h-[85svh] overflow-y-auto">
          <DialogTitle>{parityReservations ? "Etiqueta opcional" : "Asignar mesa"}</DialogTitle>
          <DialogDescription>
            {parityReservations ? `${item.partySize} personas` : `${item.zoneName} · ${item.partySize} personas`}
          </DialogDescription>
          {parityReservations ? (
            <>
              <Input aria-label="Etiqueta opcional" value={labelDraft} onChange={(event) => setLabelDraft(event.target.value)} className="admin-control" placeholder="Ej. terraza 3" maxLength={40} />
              <Button type="button" className="h-12" disabled={pending || !labelDraft.trim()} onClick={() => void run("assign", undefined, labelDraft)}>
                Guardar etiqueta
              </Button>
            </>
          ) : (
            <>
              {choices.length === 0 ? <p className="text-sm text-olive-strong">Todavía no hay mesas configuradas. Puedes marcar la llegada igual.</p> : null}
              <ul className="flex flex-col gap-2">
                {choices.map((table) => (
                  <li key={table.id}>
                    <button
                      type="button"
                      aria-pressed={choice === table.id}
                      onClick={() => setChoice(table.id)}
                      className="flex min-h-11 w-full items-center justify-between rounded-2xl border border-olive-line px-3 text-left text-sm font-semibold text-olive"
                    >
                      {table.data.label}
                      <span className="font-medium text-olive-muted">{table.data.seatsMax} pers.</span>
                    </button>
                  </li>
                ))}
              </ul>
              <Button type="button" className="h-12" disabled={pending || !choice} onClick={() => void run("assign", choice)}>
                Confirmar asignación
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent>
          <DialogTitle>¿Finalizar atención?</DialogTitle>
          <DialogDescription>
            Vas a finalizar la atención de {item.customerName}
            {item.tableLabel ? (parityReservations ? `, ${item.tableLabel}` : `, mesa ${item.tableLabel}`) : ""}.
            {parityReservations ? " El cupo queda liberado para otra reserva." : " La mesa deja de estar apartada para esta reserva."}
          </DialogDescription>
          <div className="flex flex-col gap-2">
            <Button type="button" variant="secondary" className="h-12" onClick={() => setFinishOpen(false)}>
              Volver
            </Button>
            <Button type="button" className="h-12" disabled={pending} onClick={() => void run("complete")}>
              Confirmar finalización
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </article>
  )
}

export { CasaServiceBoard }