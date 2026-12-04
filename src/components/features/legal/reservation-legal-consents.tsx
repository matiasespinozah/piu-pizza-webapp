"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { legalCondicionesHref, legalPrivacidadHref } from "@/lib/legal/meta"
import { cn } from "@/lib/utils"

type ReservationLegalConsentsProps = {
  termsAccepted: boolean
  marketingOptIn: boolean
  onTermsAcceptedChange: (value: boolean) => void
  onMarketingOptInChange: (value: boolean) => void
  termsError?: string
  disabled?: boolean
  className?: string
}

function legalLink(href: string, label: string) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="relative z-10 inline py-1 font-semibold text-terracotta underline decoration-terracotta underline-offset-2 outline-none hover:text-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
      }}
    >
      {label}
    </a>
  )
}

function ReservationLegalConsents({
  termsAccepted,
  marketingOptIn,
  onTermsAcceptedChange,
  onMarketingOptInChange,
  termsError,
  disabled,
  className,
}: ReservationLegalConsentsProps) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="grid gap-2">
        <div className="flex min-h-11 items-start gap-3 text-sm leading-5 text-olive">
          <Checkbox
            id="reservation-terms-accepted"
            checked={termsAccepted}
            disabled={disabled}
            className="mt-0.5"
            aria-invalid={termsError ? true : undefined}
            aria-describedby="reservation-terms-copy"
            onCheckedChange={(value) => onTermsAcceptedChange(value === true)}
          />
          <p id="reservation-terms-copy">
            He leído y acepto las {legalLink(legalCondicionesHref, "condiciones de reserva")} y declaro conocer la{" "}
            {legalLink(legalPrivacidadHref, "Política de Privacidad")}.
          </p>
        </div>
        {termsError ? (
          <p className="text-sm font-semibold text-terracotta" role="alert">
            {termsError}
          </p>
        ) : null}
      </div>
      <div className="flex min-h-11 items-start gap-3 text-sm leading-5 text-olive">
        <Checkbox
          id="reservation-marketing-opt-in"
          checked={marketingOptIn}
          disabled={disabled}
          className="mt-0.5"
          aria-describedby="reservation-marketing-copy"
          onCheckedChange={(value) => onMarketingOptInChange(value === true)}
        />
        <label htmlFor="reservation-marketing-opt-in" id="reservation-marketing-copy" className="cursor-pointer">
          Acepto recibir promociones, descuentos y novedades de PIÙ Pizza &amp; Dolce por correo electrónico. (Opcional)
        </label>
      </div>
    </div>
  )
}

export { ReservationLegalConsents }