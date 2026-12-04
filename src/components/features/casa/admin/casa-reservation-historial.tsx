"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronLeft, Search } from "lucide-react"

import { CasaReservationListCard } from "@/components/features/casa/admin/casa-reservation-list-card"
import { Heading } from "@/components/ui/typography"
import { loadCasaDesk } from "@/components/features/casa/admin/casa-desk-client"
import { casaToListItem } from "@/lib/casa/admin/reservation-list"
import type { ReservationListItem } from "@/lib/reservations/views"

import "@/components/features/admin/admin-shell.css"

function CasaReservationHistorial() {
  const [items, setItems] = useState<ReservationListItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let gone = false
    loadCasaDesk("reservations")
      .then((body) => {
        if (gone) return
        setItems((body.items ?? []).map((row) => casaToListItem(row)))
        setNextCursor(body.nextCursor ?? null)
        setReady(true)
      })
      .catch(() => {
        if (!gone) setReady(false)
      })
    return () => {
      gone = true
    }
  }, [])

  const partial = Boolean(nextCursor)
  const caption =
    items.length === 0 ? "Sin resultados" : partial ? `${items.length} en esta página` : `${items.length} ${items.length === 1 ? "solicitud" : "solicitudes"}`

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-2">
        <Link href="/casa-admin/reservas" className="inline-flex h-11 w-fit items-center gap-1 text-sm font-semibold text-olive">
          <ChevronLeft aria-hidden className="size-4" />
          Reservas
        </Link>
        <Heading as="h1" size="h3">
          Todas las reservas
        </Heading>
        <p className="text-sm text-olive-muted">De la visita más reciente a la más antigua. Cuarenta por página.</p>
      </header>

      {!ready ? (
        <p className="admin-card p-4 text-sm text-olive-strong">Cargando reservas de Casa…</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-2.5">
          <p className="px-1 text-xs font-semibold text-olive-muted">{caption}</p>
          <ul className="flex flex-col gap-2.5">
            {items.length === 0 ? (
              <li className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-olive-line px-6 py-10 text-center">
                <Search aria-hidden className="size-6 text-olive-soft" />
                <p className="text-sm text-olive-muted">Todavía no hay reservas guardadas.</p>
              </li>
            ) : null}
            {items.map((item) => (
              <li key={item.id}>
                <CasaReservationListCard item={item} zoneLabel={item.zoneLabel ?? "Sin zona"} href={`/casa-admin/reservas?id=${item.id}#detalle`} selected={false} />
              </li>
            ))}
          </ul>
          {nextCursor ? (
            <button
              type="button"
              className="inline-flex h-11 items-center justify-center rounded-xl border border-olive-line text-sm font-semibold text-olive"
              disabled={pending}
              onClick={() => {
                setPending(true)
                loadCasaDesk("reservations", nextCursor)
                  .then((body) => {
                    setItems((current) => {
                      const seen = new Set(current.map((item) => item.id))
                      return [
                        ...current,
                        ...(body.items ?? [])
                          .map((row) => casaToListItem(row))
                          .filter((item) => !seen.has(item.id)),
                      ]
                    })
                    setNextCursor(body.nextCursor ?? null)
                  })
                  .finally(() => setPending(false))
              }}
            >
              Ver más
            </button>
          ) : null}
        </div>
      )}
    </div>
  )
}

export { CasaReservationHistorial }