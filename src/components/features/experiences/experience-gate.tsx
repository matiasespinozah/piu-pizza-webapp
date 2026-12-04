import Image from "next/image"
import Link from "next/link"
import { Fragment } from "react"

import casa from "@/assets/home/casa-piu.webp"
import cocinaMobile from "@/assets/home/cocina-piu-mobile.webp"
import cocina from "@/assets/home/cocina-piu.webp"
import { Logo } from "@/components/ui/logo"
import { cn } from "@/lib/utils"
import { experiences } from "@/lib/venues"

import "./experience-gate.css"

const restaurantAlt = "Cocina de PIÙ Pizzas: mesón con el logo, horno de piedra y lámparas de mimbre."
const casaAlt = "Casa PIÙ: Pizzas y Cafetería."

function ExperienceGate() {
  return (
    <main className="experience-split relative h-svh w-full overflow-hidden bg-olive">
      <ExperienceBrand />
      <h1 className="sr-only">Elige tu experiencia</h1>
      {experiences.map((venue, index) => (
        <Fragment key={venue.id}>
          {index === 1 && <Seam />}
          {venue.id === "casa" ? (
            <section
              aria-label="Casa PIÙ, pronto más novedades"
              className={cn("experience-panel relative block min-h-0 overflow-hidden", index === 0 ? "experience-panel--before" : "experience-panel--after")}
            >
              <CasaPhoto />
              <span className="experience-panel-scrim" aria-hidden />
              <span className="experience-panel-edge" aria-hidden />
              <PanelCopy venue={venue} />
            </section>
          ) : (
          <Link
            href={venue.href}
            className={cn(
              "experience-panel group relative block min-h-0 overflow-hidden outline-none focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-6px] focus-visible:outline-cream active:brightness-95 motion-reduce:active:brightness-100",
              index === 0 ? "experience-panel--before" : "experience-panel--after",
            )}
          >
            <RestaurantPhoto />
            <span className="experience-panel-scrim" aria-hidden />
            <span className="experience-panel-edge" aria-hidden />
            <PanelCopy venue={venue} lift />
          </Link>
          )}
        </Fragment>
      ))}
    </main>
  )
}

function PanelCopy({ venue, lift = false }: { venue: (typeof experiences)[number]; lift?: boolean }) {
  return (
    <span className={cn("experience-panel-copy pointer-events-none absolute inset-x-0 bottom-0 z-[3] flex flex-col items-center px-5 pb-[max(2.35rem,env(safe-area-inset-bottom))] text-center text-cream md:px-8 md:pb-12", lift && "max-md:pb-14")}>
      <span className="font-label text-[0.65rem] font-semibold tracking-[0.16em] text-terracotta-soft uppercase">{venue.kicker}</span>
      <span className="mt-1.5 block font-heading text-[1.5rem] leading-tight font-bold tracking-[-0.02em] md:text-[2.15rem]">{venue.name}</span>
      <span className="mt-4 inline-flex min-h-11 items-center rounded-full bg-cream px-5 text-sm font-semibold text-olive shadow-tactile md:mt-5 md:px-6">{venue.action}</span>
      <span className="mt-3 max-w-[18rem] text-sm leading-snug text-cream/90 md:mt-3.5 md:text-[0.9375rem]">{venue.address}</span>
    </span>
  )
}

function ExperienceBrand() {
  return (
    <Link
      href="/experiencias"
      className="experience-brand absolute inset-x-0 top-0 z-30 flex justify-center outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream"
      aria-label="PIÙ, elegir experiencia"
    >
      <span className="experience-brand-plate flex flex-col items-center rounded-b-2xl bg-cream px-5 pb-3 pt-safe shadow-[0_12px_32px_-12px_rgba(22,27,16,0.45)] md:rounded-b-3xl md:px-6 md:pb-3.5">
        <Logo priority size={96} className="size-[3.65rem] md:size-20" alt="" />
        <span className="sr-only">PIÙ — Pizza & Dolce</span>
      </span>
    </Link>
  )
}

function Seam() {
  return (
    <div className="experience-seam" aria-hidden>
      <span className="experience-seam-glow" />
      <span className="experience-seam-line" />
      <span className="experience-seam-spark" />
    </div>
  )
}

function RestaurantPhoto() {
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={cocina.src} type="image/webp" />
      <img
        src={cocinaMobile.src}
        alt={restaurantAlt}
        width={cocinaMobile.width}
        height={cocinaMobile.height}
        fetchPriority="high"
        decoding="async"
        className="experience-photo absolute inset-0 h-full w-full object-cover object-center md:object-[center_bottom]"
      />
    </picture>
  )
}

function CasaPhoto() {
  return (
    <Image
      src={casa}
      alt={casaAlt}
      fill
      priority
      sizes="(min-width: 768px) 50vw, 100vw"
      className="experience-photo object-cover object-center"
    />
  )
}

export { ExperienceGate }