import Image from "next/image"
import Link from "next/link"
import { MessageCircle } from "lucide-react"

import { maintenanceBody, maintenanceFooter, maintenanceTitle } from "@/lib/maintenance/document"
import { publicWhatsappVenues } from "@/lib/public-venues"

function MaintenanceScreen() {
  const venues = publicWhatsappVenues()
  const restaurant = venues.find((item) => item.id === "restaurant")
  const casa = venues.find((item) => item.id === "casa")
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-cream px-5 py-10 text-olive">
      <div className="flex w-full max-w-md flex-col items-center text-center">
        <div className="mb-8">
          <Image src="/logos/logopiu.png" alt="PIÙ" width={168} height={72} className="h-16 w-auto" priority />
          <p className="mt-2 font-label text-xs font-semibold tracking-[0.22em] text-terracotta uppercase">Pizza &amp; Dolce</p>
        </div>
        <div className="mb-8 flex size-28 items-center justify-center rounded-full border border-olive-line bg-surface-raised">
          <span className="font-heading text-5xl leading-none text-olive" aria-hidden>
            ♨
          </span>
        </div>
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-olive sm:text-3xl">{maintenanceTitle}</h1>
        <p className="mt-4 text-base leading-relaxed text-olive-strong">{maintenanceBody()}</p>
        <div className="mt-8 flex w-full flex-col gap-3">
          {restaurant ? (
            <Link
              href={restaurant.href}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-olive px-5 py-3 font-label text-sm font-semibold text-cream"
            >
              <MessageCircle className="size-5 shrink-0" aria-hidden />
              WhatsApp Restaurant PIÙ
            </Link>
          ) : null}
          {casa ? (
            <Link
              href={casa.href}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-olive px-5 py-3 font-label text-sm font-semibold text-cream"
            >
              <MessageCircle className="size-5 shrink-0" aria-hidden />
              WhatsApp Casa PIÙ
            </Link>
          ) : null}
        </div>
        <p className="mt-10 text-sm text-olive-muted">{maintenanceFooter}</p>
        <p className="mt-6 text-sm">
          <Link href="/admin/login" className="font-semibold text-terracotta underline-offset-2 hover:underline">
            Acceso del equipo
          </Link>
        </p>
      </div>
    </main>
  )
}

export { MaintenanceScreen }