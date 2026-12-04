"use client"

import { useState } from "react"

import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { Button } from "@/components/ui/button"
import { Container, Section } from "@/components/ui/layout"
import { Heading, Text } from "@/components/ui/typography"

type View = {
  publicCode: string
  status: string
  date: string
  time: string
  partySize: number
  zoneName: string
}

const labels: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  rejected: "Rechazada",
  reschedule_requested: "Reagendada",
  cancelled: "Cancelada",
  arrived: "Llegó",
  completed: "Finalizada",
}

function CasaReservationStatusLive() {
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

  async function load() {
    setPending(true)
    setError("")
    try {
      const response = await fetch("/api/casa/demo/status", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
      })
      const payload = (await response.json()) as Partial<View> & { error?: string }
      if (!response.ok || !payload.publicCode) {
        setView(null)
        setError(response.status === 401 ? "Este navegador no tiene una demostración local para consultar." : "No se pudo consultar esa demostración.")
        return
      }
      setView({
        publicCode: payload.publicCode,
        status: payload.status ?? "",
        date: payload.date ?? "",
        time: payload.time ?? "",
        partySize: payload.partySize ?? 0,
        zoneName: payload.zoneName ?? "",
      })
    } catch {
      setError("El emulador local no está disponible.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="bg-cream">
      <CasaHeader page="reservas" />
      <main className="pt-[calc(env(safe-area-inset-top)+4rem)]">
        <Section spacing="sm">
          <Container className="max-w-xl">
            <p className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta uppercase">Demostración local · emulador</p>
            <Heading as="h1" size="h2" className="mt-3">
              Estado de la prueba
            </Heading>
            <Text className="mt-3">
              La consulta usa la cookie segura de seguimiento de este sitio. Un código CASA- no alcanza, y esta página no abre el seguimiento del restaurante.
            </Text>
            <Button type="button" variant="accent" className="mt-6 h-12 w-full" disabled={pending} onClick={() => void load()}>
              {pending ? "Consultando…" : "Consultar el emulador"}
            </Button>
            {error ? <p className="mt-4 text-sm font-semibold text-terracotta" role="alert">{error}</p> : null}
            {view ? (
              <div className="mt-4 rounded-3xl border border-olive-line bg-surface-raised p-5">
                <p className="font-heading text-2xl font-extrabold text-olive">{view.publicCode}</p>
                <p className="mt-3 text-sm leading-relaxed text-olive-strong">
                  {labels[view.status] ?? view.status}. {view.partySize} personas, {view.date} {view.time}, {view.zoneName}.
                </p>
              </div>
            ) : null}
          </Container>
        </Section>
      </main>
      <CasaFooter />
    </div>
  )
}

export { CasaReservationStatusLive }