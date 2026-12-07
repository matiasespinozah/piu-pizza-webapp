import { CalendarIcon, MinusIcon, PlusIcon } from "lucide-react"

import { FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { maxPartyFor } from "@/lib/reservations/configuration"
import type { ReservationDraft, ReservationErrors } from "@/lib/reservations/types"

function CasaReservationDateStep({
  draft,
  errors,
  today,
  maxPartySalon,
  onChange,
}: {
  draft: ReservationDraft
  errors: ReservationErrors
  today: string
  maxPartySalon?: number
  onChange: (patch: Partial<ReservationDraft>) => void
}) {
  const min = 1
  const max = maxPartySalon ?? maxPartyFor("salon")

  return (
    <div className="flex flex-col gap-5">
      <div className="min-w-0">
        <FieldLabel htmlFor="casa-reservation-date" className="max-w-full">
          Fecha
        </FieldLabel>
        <div className="relative mt-2 min-w-0">
          <Input
            id="casa-reservation-date"
            type="date"
            value={draft.date}
            min={today || undefined}
            autoComplete="off"
            className="reservation-date relative block max-w-full appearance-none bg-cream pr-11"
            aria-invalid={errors.date ? true : undefined}
            onChange={(event) => onChange({ date: event.target.value, preferredTime: "" })}
          />
          <CalendarIcon aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-olive" />
        </div>
        <FieldError id="casa-reservation-date-error">{errors.date}</FieldError>
      </div>

      <div>
        <FieldLabel id="casa-reservation-party-label">Personas</FieldLabel>
        <div className="mt-2 flex h-14 items-center justify-between rounded-full bg-cream px-2">
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-full text-olive outline-none hover:bg-olive-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-45"
            aria-label="Menos personas"
            disabled={draft.partySize <= min}
            onClick={() => onChange({ partySize: draft.partySize - 1 })}
          >
            <MinusIcon aria-hidden />
          </button>
          <span aria-live="polite" aria-labelledby="casa-reservation-party-label" className="font-heading text-2xl font-bold text-olive tabular-nums">
            {draft.partySize}
          </span>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-full text-olive outline-none hover:bg-olive-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-45"
            aria-label="Más personas"
            disabled={draft.partySize >= max}
            onClick={() => onChange({ partySize: draft.partySize + 1 })}
          >
            <PlusIcon aria-hidden />
          </button>
        </div>
        <p className="mt-2 text-sm text-olive-strong">Hasta {max} personas por solicitud.</p>
        <FieldError>{errors.partySize}</FieldError>
      </div>
    </div>
  )
}

export { CasaReservationDateStep }