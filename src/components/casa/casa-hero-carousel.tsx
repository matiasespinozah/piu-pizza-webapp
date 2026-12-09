"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { cn } from "@/lib/utils"

const AUTO_MS = 5000
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

type CasaHeroSlide = {
  id: string
  alt: string
  desktopSrc: string
  mobileSrc: string
  objectClassName: string
}

const casaHeroSlides: readonly CasaHeroSlide[] = [
  {
    id: "exterior",
    alt: "Fachada de Casa PIÙ en Av. Santa Rosa.",
    desktopSrc: "/exterior_casapiu.png",
    mobileSrc: "/exterior_casapiu.mobile.png",
    objectClassName: "object-[center_42%] md:object-bottom",
  },
  {
    id: "roll",
    alt: "Roll de Casa PIÙ con relleno y presentación en la terraza.",
    desktopSrc: "/roll_casapiu_desktop.png",
    mobileSrc: "/roll_casapiu_mobile.png",
    objectClassName: "object-[center_45%] md:object-bottom",
  },
] as const

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY)
  media.addEventListener("change", onStoreChange)
  return () => media.removeEventListener("change", onStoreChange)
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

const arrowClassName =
  "pointer-events-auto absolute top-1/2 z-20 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-cream/20 bg-olive/30 text-cream shadow-sm backdrop-blur-[2px] transition hover:border-cream/35 hover:bg-olive/45 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream md:opacity-80 md:hover:opacity-100"

function CasaHeroSlidePhoto({ slide, eager }: { slide: CasaHeroSlide; eager: boolean }) {
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={slide.desktopSrc} />
      <img
        src={slide.mobileSrc}
        alt={slide.alt}
        decoding="async"
        fetchPriority={eager ? "high" : "auto"}
        loading={eager ? "eager" : "lazy"}
        className={cn("absolute inset-0 size-full object-cover", slide.objectClassName)}
      />
    </picture>
  )
}

function CasaHeroCarouselDots({
  index,
  onGoTo,
  className,
}: {
  index: number
  onGoTo: (next: number) => void
  className?: string
}) {
  return (
    <div className={cn(className)}>
      <div className="flex items-center gap-2.5 rounded-full border border-cream/25 bg-olive/55 px-3.5 py-2 shadow-sm backdrop-blur-[2px]">
        {casaHeroSlides.map((slide, dotIndex) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Mostrar foto: ${slide.alt}`}
            aria-current={dotIndex === index ? "true" : undefined}
            className={cn(
              "size-2.5 rounded-full border border-cream/40 motion-safe:transition motion-safe:duration-300 md:size-3",
              dotIndex === index ? "scale-110 bg-cream" : "bg-cream/40 hover:bg-cream/65",
            )}
            onClick={() => onGoTo(dotIndex)}
          />
        ))}
      </div>
    </div>
  )
}

function CasaHeroCarousel({
  index: controlledIndex,
  onIndexChange,
}: {
  index?: number
  onIndexChange?: (index: number) => void
} = {}) {
  const slideCount = casaHeroSlides.length
  const [uncontrolledIndex, setUncontrolledIndex] = useState(0)
  const controlled = controlledIndex !== undefined && onIndexChange !== undefined
  const index = controlled ? controlledIndex : uncontrolledIndex
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false)
  const paused = useRef(false)
  const timer = useRef(0)

  const goTo = useCallback(
    (next: number) => {
      const normalized = ((next % slideCount) + slideCount) % slideCount
      if (controlled) onIndexChange?.(normalized)
      else setUncontrolledIndex(normalized)
    },
    [controlled, onIndexChange, slideCount],
  )

  const goNext = useCallback(() => goTo(index + 1), [goTo, index])
  const goPrev = useCallback(() => goTo(index - 1), [goTo, index])

  useEffect(() => {
    if (reducedMotion || slideCount < 2) return

    function arm() {
      window.clearTimeout(timer.current)
      if (paused.current || document.hidden) return
      timer.current = window.setTimeout(() => {
        goTo(index + 1)
      }, AUTO_MS)
    }

    arm()
    function onVisibility() {
      arm()
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.clearTimeout(timer.current)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [goTo, index, reducedMotion, slideCount])

  return (
    <div
      className="absolute inset-0"
      role="region"
      aria-roledescription="carrusel"
      aria-label="Fotos de Casa PIÙ"
      onMouseEnter={() => {
        paused.current = true
      }}
      onMouseLeave={() => {
        paused.current = false
      }}
      onFocusCapture={() => {
        paused.current = true
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) paused.current = false
      }}
    >
      {casaHeroSlides.map((slide, slideIndex) => {
        const active = slideIndex === index
        return (
          <div
            key={slide.id}
            className={cn(
              "absolute inset-0 motion-safe:transition-opacity motion-safe:duration-700 motion-safe:ease-out",
              active ? "opacity-100" : "pointer-events-none opacity-0",
            )}
            aria-hidden={!active}
          >
            <CasaHeroSlidePhoto slide={slide} eager={slideIndex === 0} />
          </div>
        )
      })}

      {slideCount > 1 ? (
        <>
          <p className="sr-only" aria-live="polite">
            {casaHeroSlides[index]?.alt}
          </p>
          <div className="pointer-events-none absolute inset-0">
            <button type="button" className={cn(arrowClassName, "left-2 md:left-4")} aria-label="Foto anterior" onClick={goPrev}>
              <ChevronLeftIcon className="size-5" aria-hidden />
            </button>
            <button type="button" className={cn(arrowClassName, "right-2 md:right-4")} aria-label="Foto siguiente" onClick={goNext}>
              <ChevronRightIcon className="size-5" aria-hidden />
            </button>
          </div>
          <CasaHeroCarouselDots
            index={index}
            onGoTo={goTo}
            className="pointer-events-auto absolute inset-x-0 bottom-[5.75rem] z-20 flex justify-center md:hidden"
          />
        </>
      ) : null}
    </div>
  )
}

export { CasaHeroCarousel, CasaHeroCarouselDots, casaHeroSlides }