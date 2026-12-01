import Image from "next/image"
import { cn } from "cn"

import { NavidadStarMark } from "@/components/features/menu/navidad-star-mark"
import { SantaHatMark } from "@/components/features/menu/santa-hat-mark"
import { Container } from "@/components/ui/layout"
import { Eyebrow } from "@/components/ui/typography"

type MenuHeaderProps = {
  seasonal?: boolean
}

/** Entrada compacta de `/carta`: tipográfica, sin fotografía. */
function MenuHeader({ seasonal = false }: MenuHeaderProps) {
  return (
    <header
      className={cn(
        "relative z-10 pt-10 pb-7 sm:pt-14 sm:pb-9 lg:pt-20 lg:pb-12",
        seasonal ? "carta-navidad-header overflow-visible" : "overflow-hidden bg-cream",
      )}
    >
      <Container className="relative">
        <div className="hero-rise hero-rise-1 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className={cn("h-px w-7 shrink-0", seasonal ? "bg-(--carta-nav-red)" : "bg-terracotta")} aria-hidden />
          {seasonal ? (
            <p className="font-label text-[0.6875rem] font-semibold tracking-[0.22em] text-(--carta-nav-red) uppercase">
              Pizza &amp; Dolce
            </p>
          ) : (
            <Eyebrow className="text-terracotta">Pizza & Dolce</Eyebrow>
          )}
          {seasonal ? (
            <span className="inline-flex items-center gap-2">
              <span className="carta-navidad-pill inline-flex min-h-8 items-center gap-1.5 rounded-4xl px-3 py-1 font-label text-[0.6875rem] font-semibold tracking-[0.16em] uppercase">
                <NavidadStarMark className="size-3.5" pulse />
                Navidad
              </span>
              <Image
                src="/capibara_navidena.png"
                alt=""
                width={79}
                height={79}
                sizes="40px"
                className="h-10 w-10 shrink-0 object-contain md:hidden"
                aria-hidden
              />
            </span>
          ) : null}
        </div>
        <h1 className="hero-rise hero-rise-2 mt-5 font-heading text-[clamp(2.75rem,10vw,5.5rem)] leading-[0.95] font-black tracking-[-0.04em] text-olive">
          {seasonal ? (
            <>
              <span className="block sm:inline">
                <span className="relative inline-block align-top">
                  <SantaHatMark className="pointer-events-none absolute top-0 left-0 z-20 w-[0.64em] -translate-x-[26%] -translate-y-[90%] -rotate-[11deg]" />
                  <span className="relative z-10">N</span>
                </span>
                uestra
              </span>{" "}
              <span className="mt-0.5 inline-flex items-baseline whitespace-nowrap sm:mt-0">
                carta
                <span className="relative ml-[0.1em] inline-flex translate-y-[0.14em]" aria-hidden>
                  <span className="inline-block size-[0.16em] min-h-[0.42rem] min-w-[0.42rem] bg-(--carta-nav-red) sm:min-h-2.5 sm:min-w-2.5" />
                </span>
              </span>
            </>
          ) : (
            <>
              Nuestra carta
              <span className="text-terracotta" aria-hidden>
                .
              </span>
            </>
          )}
        </h1>
      </Container>
    </header>
  )
}

export { MenuHeader }