"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { sendCasaDesk, type CasaGraph } from "@/components/features/casa/admin/casa-desk-client"

function CasaManualReservationForm({
  zones,
  maxParty,
  onCreated,
}: {
  zones: CasaGraph["zones"]
  maxParty: number
  onCreated: () => Promise<void>
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setMessage("")
    try {
      await sendCasaDesk({
        action: "create",
        request: {
          date: String(form.get("date") ?? ""),
          time: String(form.get("preferredTime") ?? ""),
          partySize: Number(form.get("partySize") ?? 2),
          zoneId: String(form.get("zoneId") ?? zones[0]?.id ?? ""),
          customerName: String(form.get("customerName") ?? ""),
          customerPhone: String(form.get("customerPhone") ?? ""),
          customerEmail: String(form.get("customerEmail") ?? ""),
          notes: String(form.get("notes") ?? ""),
        },
      })
      setOpen(false)
      await onCreated()
      router.refresh()
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "No se pudo crear la reserva.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" className="h-11 shrink-0">
          <Plus aria-hidden />
          Nueva reserva
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="admin-sheet max-h-[92svh] overflow-y-auto rounded-t-3xl px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <SheetTitle className="font-heading text-xl text-olive">Nueva reserva</SheetTitle>
        <SheetDescription className="text-sm text-olive-muted">Para un llamado o alguien que está en Casa. Solo queda en este local.</SheetDescription>
        <form className="mt-4 flex flex-col gap-3" onSubmit={onSubmit}>
          <Input name="customerName" required minLength={2} maxLength={80} placeholder="Nombre" aria-label="Nombre" className="bg-cream" />
          <Input name="customerPhone" required inputMode="tel" placeholder="+56 9 2721 4013" aria-label="Celular" className="bg-cream" />
          <Input name="customerEmail" type="email" inputMode="email" autoComplete="email" maxLength={120} placeholder="Correo, si lo entrega" aria-label="Correo electrónico, opcional" className="bg-cream" />
          <div className="grid grid-cols-2 gap-2">
            <Input name="date" type="date" required aria-label="Fecha" className="bg-cream" />
            <Input name="preferredTime" defaultValue="19:00" required aria-label="Hora" className="bg-cream" />
          </div>
          <Input name="partySize" inputMode="numeric" defaultValue="2" required min={1} max={maxParty} aria-label="Personas" className="bg-cream" />
          <select name="zoneId" aria-label="Zona" className="admin-control bg-cream" defaultValue={zones[0]?.id ?? ""}>
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.data.name}
              </option>
            ))}
          </select>
          <Input name="notes" placeholder="Observaciones" aria-label="Observaciones" className="bg-cream" />
          {message ? (
            <p role="alert" className="text-sm font-semibold text-status-closed">
              {message}
            </p>
          ) : null}
          <Button type="submit" className="h-12" loading={pending}>
            Guardar solicitud
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}

export { CasaManualReservationForm }