"use client"

import { useCallback, useState } from "react"

import { CasaHeroCarousel, CasaHeroCarouselDots } from "@/components/casa/casa-hero-carousel"

function CasaHeroStage() {
  const [index, setIndex] = useState(0)
  const goTo = useCallback((next: number) => setIndex(next), [])

  return (
    <>
      <div className="hero-mobile-shot casa-hero-shot relative aspect-[941/1430] w-full overflow-hidden md:absolute md:inset-[-2px] md:aspect-auto md:h-auto">
        <CasaHeroCarousel index={index} onIndexChange={setIndex} />
        <div className="hero-mobile-overlay pointer-events-none absolute inset-0 md:hidden" aria-hidden />
        <div className="hero-scrim pointer-events-none absolute inset-0 hidden md:block" aria-hidden />
        <div
          className="casa-hero-desktop-scrim pointer-events-none absolute inset-x-0 bottom-0 hidden h-28 bg-gradient-to-t from-olive/85 via-olive/35 to-transparent md:block"
          aria-hidden
        />
      </div>

      <CasaHeroCarouselDots
        index={index}
        onGoTo={goTo}
        className="pointer-events-auto absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-20 hidden justify-center md:flex"
      />
    </>
  )
}

export { CasaHeroStage }