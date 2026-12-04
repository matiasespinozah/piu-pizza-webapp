"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { CasaVisitMeter } from "@/components/casa/casa-visit-meter"
import { ReservationLegalConsents } from "@/components/features/legal/reservation-legal-consents"
import { ReservationVenueCallout } from "@/components/features/reservations/reservation-venue-callout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Container, Section } from "@/components/ui/layout"
import { Heading, Text } from "@/components/ui/typography"
import { cn } from "@/lib/utils"

type Slot = { time: string; zoneId: string; zoneName: string }

async function post(path: string, body: unknown) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  const payload = (await response.json()) as { error?: string; reason?: string }
  if (!response.ok) {
    const error = new Error(payload.reason || payload.error || "unavailable")
    error.name = payload.reason || payload.error || "unavailable"
    throw error
  }
  return payload
}

function occupiedMessage(reason: string) {
  if (reason === "overlap" || reason === "table" || reason === "capacity" || reason === "retry-exhausted") {
    return "Ese horario ya está ocupado. Elige otro."
  }
  if (reason === "idempotency") return "Esta demostración ya se usó con otros datos. Recarga la página."
  return "El emulador local no está disponible. No se creó otra reserva."
}

function CasaReservationLive() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [date, setDate] = useState("")
  const [party, setParty] = useState(2)
  const [slots, setSlots] = useState<Slot[]>([])
  const [choice, setChoice] = useState<Slot | null>(null)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(true)
  const [termsError, setTermsError] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState("")
  const [occupiedKey, setOccupiedKey] = useState("")
  const [pending, setPending] = useState(false)

  useEffect(() => {
    void fetch("/api/casa/demo/credential", { credentials: "include" }).catch(() => undefined)
  }, [])

  async function loadSlots() {
    if (!date) {
      setError("Elige una fecha.")
      return
    }
    setPending(true)
    setError("")
    setOccupiedKey("")
    try {
      const payload = (await post("/api/casa/demo/availability", { date, partySize: party })) as { slots?: Slot[] }
      const next = payload.slots ?? []
      setSlots(next)
      setChoice(next[0] ?? null)
      if (next.length === 0) setError("No hay horario libre para esa fecha y cantidad.")
      else setStep(2)
    } catch {
      setError("El emulador local no está disponible. No se guardó nada.")
    } finally {
      setPending(false)
    }
  }

  async function save() {
    setTermsError("")
    if (!termsAccepted) {
      setTermsError("Debes aceptar las condiciones de reserva y declarar conocer la política de privacidad.")
      return
    }
    if (!choice || name.trim().length < 2 || phone.trim().length < 8) {
      setError("Revisa el horario, el nombre y el teléfono de prueba.")
      return
    }
    setPending(true)
    setError("")
    setOccupiedKey("")
    try {
      const payload = (await post("/api/casa/demo/reservations", {
        date,
        time: choice.time,
        partySize: party,
        zoneId: choice.zoneId,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim(),
        marketingOptIn,
        termsAccepted: true,
      })) as { publicCode?: string }
      if (!payload.publicCode) throw new Error("empty")
      setCode(payload.publicCode)
      setStep(4)
    } catch (caught) {
      const reason = caught instanceof Error ? caught.name : ""
      if (reason === "overlap" || reason === "table" || reason === "capacity" || reason === "retry-exhausted") {
        setOccupiedKey(`${choice?.zoneId}-${choice?.time}`)
        setError(occupiedMessage(reason))
      } else setError(occupiedMessage(reason))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="bg-cream">
      <CasaVisitMeter surface="casa-reservas" />
      <CasaHeader page="reservas" />
      <main className="pt-[calc(env(safe-area-inset-top)+4rem)]">
        <Section spacing="sm">
          <Container className="max-w-xl">
            <p className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta uppercase">Demostración local · emulador · no es una reserva real</p>
            <Heading as="h1" size="h2" className="mt-3">
              Solicitud de prueba
            </Heading>
            <Text className="mt-3">
              Los datos son ficticios y se guardan solo en el emulador de este computador. No se envía WhatsApp ni correo. El acceso de seguimiento viaja en una cookie segura de este sitio, no en la URL.
            </Text>
            {step < 3 ? <ReservationVenueCallout venueId="casa" phase="intro" className="mt-6" /> : null}
            <p className="mt-6 font-label text-xs font-semibold tracking-[0.14em] text-olive-muted uppercase">Paso {Math.min(step, 3)} de 3</p>
            {step === 1 ? (
              <div className="mt-4 grid gap-4">
                <label className="grid gap-2 text-sm font-semibold text-olive">
                  Fecha
                  <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                </label>
                <label className="grid gap-2 text-sm font-semibold text-olive">
                  Personas
                  <Input inputMode="numeric" value={String(party)} onChange={(event) => setParty(Math.min(8, Math.max(1, Number(event.target.value) || 1)))} />
                </label>
              </div>
            ) : null}
            {step === 2 ? (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {slots.map((slot) => {
                  const key = `${slot.zoneId}-${slot.time}`
                  const selected = choice?.zoneId === slot.zoneId && choice.time === slot.time
                  const occupied = occupiedKey === key
                  return (
                    <Button
                      key={key}
                      type="button"
                      variant={selected ? "primary" : "secondary"}
                      className={cn("h-12", occupied && "ring-2 ring-terracotta ring-offset-2 ring-offset-cream")}
                      aria-invalid={occupied || undefined}
                      onClick={() => {
                        setChoice(slot)
                        setOccupiedKey("")
                        setError("")
                      }}
                    >
                      {slot.time} · {slot.zoneName}
                    </Button>
                  )
                })}
              </div>
            ) : null}
            {step === 3 ? (
              <div className="mt-4 grid gap-4">
                <ReservationVenueCallout venueId="casa" phase="confirm" />
                <label className="grid gap-2 text-sm font-semibold text-olive">
                  Nombre de prueba
                  <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
                </label>
                <label className="grid gap-2 text-sm font-semibold text-olive">
                  Teléfono de prueba
                  <Input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="off" />
                </label>
                <label className="grid gap-2 text-sm font-semibold text-olive">
                  Correo de prueba (opcional)
                  <Input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="off" />
                </label>
                <ReservationLegalConsents
                  termsAccepted={termsAccepted}
                  marketingOptIn={marketingOptIn}
                  termsError={termsError}
                  disabled={pending}
                  onTermsAcceptedChange={(value) => {
                    setTermsAccepted(value)
                    if (value) setTermsError("")
                  }}
                  onMarketingOptInChange={setMarketingOptIn}
                />
              </div>
            ) : null}
            {step === 4 ? (
              <div className="mt-4 rounded-3xl border border-olive-line bg-surface-raised p-5">
                <p className="font-label text-xs font-semibold tracking-[0.14em] text-terracotta uppercase">Guardada en el emulador</p>
                <p className="mt-3 font-heading text-2xl font-extrabold text-olive">{code}</p>
                <p className="mt-3 text-sm leading-relaxed text-olive-strong">
                  {party} personas, {choice?.time}, {choice?.zoneName}. El seguimiento queda en una cookie de este sitio y resiste cerrar el navegador.
                </p>
                <Button type="button" variant="secondary" className="mt-5 h-12 w-full" onClick={() => router.push("/casa/reservas/estado")}>
                  Ver el estado de prueba
                </Button>
              </div>
            ) : null}
            {error ? <p className="mt-4 text-sm font-semibold text-terracotta" role="alert">{error}</p> : null}
            {step < 4 ? (
              <Button
                type="button"
                variant="accent"
                className="mt-6 h-12 w-full"
                disabled={pending || (step === 3 && !termsAccepted)}
                onClick={() => {
                  if (step === 1) void loadSlots()
                  else if (step === 2 && choice) setStep(3)
                  else if (step === 2) setError("Elige un horario.")
                  else void save()
                }}
              >
                {pending ? "Consultando el emulador…" : step === 3 ? "Enviar la solicitud de prueba" : "Continuar"}
              </Button>
            ) : null}
          </Container>
        </Section>
      </main>
      <CasaFooter />
    </div>
  )
}

export { CasaReservationLive }