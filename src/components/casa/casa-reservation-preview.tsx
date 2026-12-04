"use client"

import { useState } from "react"

import { CasaFooter } from "@/components/casa/casa-footer"
import { CasaHeader } from "@/components/casa/casa-header"
import { ReservationLegalConsents } from "@/components/features/legal/reservation-legal-consents"
import { ReservationVenueCallout } from "@/components/features/reservations/reservation-venue-callout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Container, Section } from "@/components/ui/layout"
import { Heading, Text } from "@/components/ui/typography"

function CasaReservationPreview({ slots }: { slots: string[] }) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [party, setParty] = useState(2)
  const [time, setTime] = useState(slots[0] ?? "")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(true)
  const [termsError, setTermsError] = useState("")
  const [error, setError] = useState("")

  function next() {
    if (step === 2 && !time) {
      setError("Elige un horario de prueba.")
      return
    }
    if (step === 3) {
      setTermsError("")
      if (!termsAccepted) {
        setTermsError("Debes aceptar las condiciones de reserva y declarar conocer la política de privacidad.")
        return
      }
      if (name.trim().length < 2 || phone.trim().length < 8) {
        setError("Revisa el nombre y el teléfono de prueba.")
        return
      }
    }
    setError("")
    setStep((value) => (value < 4 ? ((value + 1) as 1 | 2 | 3 | 4) : value))
  }

  return (
    <div className="bg-cream">
      <CasaHeader page="reservas" />
      <main className="pt-[calc(env(safe-area-inset-top)+4rem)]">
        <Section spacing="sm">
          <Container className="max-w-xl">
            <p className="font-label text-xs font-semibold tracking-[0.16em] text-terracotta uppercase">Datos ficticios · no es una reserva real</p>
            <Heading as="h1" size="h2" className="mt-3">
              Solicitud de prueba
            </Heading>
            <Text className="mt-3">
              Esta vista no guarda nada, no escribe en Firestore y no confirma una mesa. El motor real solo se prueba en el emulador.
            </Text>
            {step < 3 ? <ReservationVenueCallout venueId="casa" phase="intro" className="mt-6" /> : null}
            <p className="mt-6 font-label text-xs font-semibold tracking-[0.14em] text-olive-muted uppercase">Paso {Math.min(step, 3)} de 3</p>
            {step === 1 ? (
              <div className="mt-4 grid gap-4">
                <label className="grid gap-2 text-sm font-semibold text-olive">
                  Fecha de prueba
                  <Input readOnly value="martes 1 de diciembre de 2026" />
                </label>
                <label className="grid gap-2 text-sm font-semibold text-olive">
                  Personas
                  <Input inputMode="numeric" value={String(party)} onChange={(event) => setParty(Math.min(4, Math.max(1, Number(event.target.value) || 1)))} />
                </label>
                <p className="text-sm text-olive-strong">Zona de prueba: Prueba · salón. No se elige mesa.</p>
              </div>
            ) : null}
            {step === 2 ? (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {slots.length === 0 ? <p className="col-span-2 text-sm text-olive-strong">No hay horarios de prueba.</p> : null}
                {slots.map((slot) => (
                  <Button key={slot} type="button" variant={time === slot ? "primary" : "secondary"} className="h-12" onClick={() => setTime(slot)}>
                    {slot}
                  </Button>
                ))}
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
                <p className="font-label text-xs font-semibold tracking-[0.14em] text-terracotta uppercase">Nada quedó guardado</p>
                <p className="mt-3 font-heading text-2xl font-extrabold text-olive">CASA-DEMO</p>
                <p className="mt-3 text-sm leading-relaxed text-olive-strong">
                  {party} personas, {time}, Prueba · salón. Este código no sirve para consultar una reserva ni abre el seguimiento del restaurante.
                </p>
              </div>
            ) : null}
            {error ? <p className="mt-4 text-sm font-semibold text-terracotta">{error}</p> : null}
            {step < 4 ? (
              <Button type="button" variant="accent" className="mt-6 h-12 w-full" disabled={step === 3 && !termsAccepted} onClick={next}>
                {step === 3 ? "Ver el resumen de prueba" : "Continuar"}
              </Button>
            ) : null}
          </Container>
        </Section>
      </main>
      <CasaFooter />
    </div>
  )
}

export { CasaReservationPreview }
