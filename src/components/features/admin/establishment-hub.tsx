import type { ReactNode } from "react"
import Image from "next/image"
import Link from "next/link"

import casa from "@/assets/home/casa-piu.webp"
import cocinaMobile from "@/assets/home/cocina-piu-mobile.webp"
import cocina from "@/assets/home/cocina-piu.webp"
import { Heading } from "@/components/ui/typography"
import { cn } from "cn"

type EstablishmentHubProps = {
  casaUnavailable?: boolean
}

const restaurantAlt = "Cocina de PIÙ Pizzas Restaurant."
const casaAlt = "Casa PIÙ."

function EstablishmentHub({ casaUnavailable = false }: EstablishmentHubProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="text-center">
        <Heading as="h1" size="h3">
          ¿Dónde deseas trabajar?
        </Heading>
        <p className="mt-2 font-heading text-lg font-bold text-terracotta">Elige local</p>
      </div>

      {casaUnavailable ? (
        <p className="rounded-xl border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-center text-sm font-medium text-olive" role="status">
          Casa PIÙ no está disponible en este entorno. Puedes seguir en Restaurant.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <EstablishmentCard
          href="/admin"
          title="Restaurant PIÙ"
          image={
            <picture>
              <source media="(min-width: 640px)" srcSet={cocina.src} type="image/webp" />
              <Image
                src={cocinaMobile}
                alt={restaurantAlt}
                sizes="(max-width: 640px) 100vw, 50vw"
                className="h-full w-full object-cover"
                placeholder="blur"
              />
            </picture>
          }
        />
        <EstablishmentCard
          href={casaUnavailable ? undefined : "/admin/casa/session/bootstrap"}
          title="Casa PIÙ"
          disabled={casaUnavailable}
          image={
            <Image
              src={casa}
              alt={casaAlt}
              sizes="(max-width: 640px) 100vw, 50vw"
              className="h-full w-full object-cover"
              placeholder="blur"
            />
          }
        />
      </div>

      <Link
        href="/"
        className="self-center text-sm font-semibold text-olive-muted underline-offset-4 hover:text-foreground hover:underline"
      >
        Volver al sitio
      </Link>
    </div>
  )
}

function EstablishmentCard({
  href,
  title,
  image,
  disabled = false,
}: {
  href?: string
  title: string
  image: ReactNode
  disabled?: boolean
}) {
  const shell = cn(
    "flex min-h-[11rem] flex-col overflow-hidden rounded-xl border border-olive-line bg-surface-raised shadow-lift sm:min-h-[14rem]",
    disabled ? "opacity-60" : "transition-shadow hover:shadow-lift",
  )
  const inner = (
    <>
      <div className="relative h-36 w-full overflow-hidden sm:h-44">{image}</div>
      <div className="flex flex-1 flex-col justify-center p-4 text-left">
        <span className="font-heading text-lg font-bold text-olive">{title}</span>
      </div>
    </>
  )

  if (disabled || !href) {
    return (
      <div className={shell} aria-disabled="true">
        {inner}
      </div>
    )
  }

  return (
    <Link href={href} className={cn(shell, "outline-none focus-visible:ring-2 focus-visible:ring-olive focus-visible:ring-offset-2")}>
      {inner}
    </Link>
  )
}

export { EstablishmentHub }