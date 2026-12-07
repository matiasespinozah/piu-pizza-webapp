"use client"

import { useEffect, useRef, useSyncExternalStore } from "react"

import type { CasaVisitSurface } from "@/lib/casa/metrics/visit"
import { maxStaySeconds } from "@/lib/metrics/carta-visit"

type CasaReservationProgress = { reached: boolean; saved: boolean }

let casaReservationProgress: CasaReservationProgress = { reached: false, saved: false }

function noteCasaReservationProgress(next: CasaReservationProgress) {
  casaReservationProgress = {
    reached: casaReservationProgress.reached || next.reached,
    saved: casaReservationProgress.saved || next.saved,
  }
}

function send(surface: CasaVisitSurface, seconds: number, extra?: { reached?: true; savedSeconds?: number }) {
  const payload = JSON.stringify({ surface, seconds, ...extra })
  try {
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" })
      if (navigator.sendBeacon("/api/casa/visitas", blob)) return
    }
  } catch {
    // Sigue el fetch de abajo.
  }
  void fetch("/api/casa/visitas", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => undefined)
}

function CasaVisitMeter({ surface }: { surface: CasaVisitSurface }) {
  const clock = useRef({ accumulated: 0, visibleSince: 0 })
  const hidden = useSyncExternalStore(
    (onChange) => {
      const listener = () => onChange()
      document.addEventListener("visibilitychange", listener)
      return () => document.removeEventListener("visibilitychange", listener)
    },
    () => document.visibilityState === "hidden",
    () => false,
  )

  useEffect(() => {
    let sent = false
    const node = clock.current

    function pause() {
      if (!node.visibleSince) return
      node.accumulated += Date.now() - node.visibleSince
      node.visibleSince = 0
    }

    function resume() {
      if (node.visibleSince) return
      node.visibleSince = Date.now()
    }

    function flush() {
      if (sent) return
      pause()
      const seconds = Math.min(maxStaySeconds, Math.round(node.accumulated / 1000))
      if (seconds >= 1) {
        sent = true
        send(surface, seconds, surface === "casa-reservas" ? { ...(casaReservationProgress.reached ? { reached: true as const } : {}), ...(casaReservationProgress.saved ? { savedSeconds: seconds } : {}) } : undefined)
      }
    }

    resume()
    window.addEventListener("pagehide", flush)
    return () => {
      window.removeEventListener("pagehide", flush)
      flush()
    }
  }, [surface])

  useEffect(() => {
    if (hidden) pauseClock(clock.current)
    else resumeClock(clock.current)
  }, [hidden])

  return null
}

function pauseClock(node: { accumulated: number; visibleSince: number }) {
  if (!node.visibleSince) return
  node.accumulated += Date.now() - node.visibleSince
  node.visibleSince = 0
}

function resumeClock(node: { accumulated: number; visibleSince: number }) {
  if (node.visibleSince) return
  node.visibleSince = Date.now()
}

export { CasaVisitMeter, noteCasaReservationProgress }