"use client"

import { useState } from "react"

type MailKind = "received" | "confirmed" | "rejected" | "cancelled"
type MailSet = Record<MailKind, { html: string }>

function MailPreview({ restaurant, casa }: { restaurant: MailSet; casa: MailSet }) {
  const [venue, setVenue] = useState<"restaurant" | "casa">("restaurant")
  const [kind, setKind] = useState<MailKind>("received")
  const [width, setWidth] = useState<375 | 600>(375)
  const set = venue === "restaurant" ? restaurant : casa
  const html = set[kind].html

  return (
    <main className="min-h-svh bg-cream px-4 py-6 text-olive">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <h1 className="font-heading text-2xl">Vista previa de correos de reserva</h1>
        <p className="text-sm text-olive-strong">Datos de ejemplo. Restaurant y Casa Più. No envía correos.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="min-h-11 rounded-full bg-olive px-4 text-sm font-semibold text-cream" onClick={() => setVenue("restaurant")} aria-pressed={venue === "restaurant"}>
            Restaurant
          </button>
          <button type="button" className="min-h-11 rounded-full bg-olive px-4 text-sm font-semibold text-cream" onClick={() => setVenue("casa")} aria-pressed={venue === "casa"}>
            Casa Più
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="min-h-11 rounded-full border border-olive px-4 text-sm font-semibold" onClick={() => setKind("received")} aria-pressed={kind === "received"}>
            Solicitud recibida
          </button>
          <button type="button" className="min-h-11 rounded-full border border-olive px-4 text-sm font-semibold" onClick={() => setKind("confirmed")} aria-pressed={kind === "confirmed"}>
            Confirmada
          </button>
          <button type="button" className="min-h-11 rounded-full border border-olive px-4 text-sm font-semibold" onClick={() => setKind("rejected")} aria-pressed={kind === "rejected"}>
            Rechazada
          </button>
          <button type="button" className="min-h-11 rounded-full border border-olive px-4 text-sm font-semibold" onClick={() => setKind("cancelled")} aria-pressed={kind === "cancelled"}>
            Cancelada
          </button>
          <button type="button" className="min-h-11 rounded-full border border-olive px-4 text-sm font-semibold" onClick={() => setWidth(375)} aria-pressed={width === 375}>
            Celular
          </button>
          <button type="button" className="min-h-11 rounded-full border border-olive px-4 text-sm font-semibold" onClick={() => setWidth(600)} aria-pressed={width === 600}>
            Escritorio
          </button>
        </div>
        <iframe title="Vista previa del correo" srcDoc={html} className="mx-auto h-[80svh] max-w-full border border-olive-line bg-cream" style={{ width }} />
      </div>
    </main>
  )
}

export { MailPreview }