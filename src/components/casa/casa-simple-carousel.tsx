"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { cn } from "@/lib/utils"

const AUTO_MS = 5000
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

type CasaCarouselSlide = {
  id: string
  src: string
  alt: string
}

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY)
  media.addEventListener("change", onStoreChange)
  return () => media.removeEventListener("change", onStoreChange)
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

const arrowClassName =
  "pointer-events-auto absolute top-1/2 z-20 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-cream/25 bg-olive/45 text-cream shadow-sm backdrop-blur-[2px] transition hover:border-cream/40 hover:bg-olive/60 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cream md:opacity-85 md:hover:opacity-100"

function CasaSimpleCarousel({
  slides,
  className,
  autoMs = AUTO_MS,
}: {
  slides: readonly CasaCarouselSlide[]
  className?: string
  autoMs?: number
}) {
  const slideCount = slides.length
  const [index, setIndex] = useState(0)
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false)
  const paused = useRef(false)
  const timer = useRef(0)

  const goTo = useCallback(
    (next: number) => {
      setIndex(((next % slideCount) + slideCount) % slideCount)
    },
    [slideCount],
  )

  const goNext = useCallback(() => goTo(index + 1), [goTo, index])
  const goPrev = useCallback(() => goTo(index - 1), [goTo, index])

  useEffect(() => {
    if (reducedMotion || slideCount < 2) return

    function arm() {
      window.clearTimeout(timer.current)
      if (paused.current || document.hidden) return
      timer.current = window.setTimeout(() => {
        setIndex((current) => (current + 1) % slideCount)
      }, autoMs)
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
  }, [autoMs, index, reducedMotion, slideCount])

  if (slideCount === 0) return null

  return (
    <div
      className={cn("relative size-full", className)}
      role="region"
      aria-roledescription="carrusel"
      aria-label="Fotos de la terraza"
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
      {slides.map((slide, slideIndex) => {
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.src}
              alt={slide.alt}
              decoding="async"
              fetchPriority={slideIndex === 0 ? "high" : "auto"}
              loading={slideIndex === 0 ? "eager" : "lazy"}
              className="size-full object-cover object-center"
            />
          </div>
        )
      })}

      {slideCount > 1 ? (
        <>
          <p className="sr-only" aria-live="polite">
            {slides[index]?.alt}
          </p>
          <div className="pointer-events-none absolute inset-0">
            <button type="button" className={cn(arrowClassName, "left-2 md:left-4")} aria-label="Foto anterior" onClick={goPrev}>
              <ChevronLeftIcon className="size-5" aria-hidden />
            </button>
            <button type="button" className={cn(arrowClassName, "right-2 md:right-4")} aria-label="Foto siguiente" onClick={goNext}>
              <ChevronRightIcon className="size-5" aria-hidden />
            </button>
          </div>
          <div className="pointer-events-auto absolute inset-x-0 bottom-[5.75rem] z-20 flex justify-center gap-2.5 sm:bottom-[6.25rem]">
            {slides.map((slide, dotIndex) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Mostrar foto: ${slide.alt}`}
                aria-current={dotIndex === index ? "true" : undefined}
                className={cn(
                  "size-2.5 rounded-full border border-cream/40 motion-safe:transition motion-safe:duration-300",
                  dotIndex === index ? "scale-110 bg-cream" : "bg-cream/40 hover:bg-cream/60",
                )}
                onClick={() => goTo(dotIndex)}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

export { CasaSimpleCarousel }
export type { CasaCarouselSlide }