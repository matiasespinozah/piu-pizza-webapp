"use client"

import { useEffect } from "react"

function CasaAvailabilityRefresh({ onTick }: { onTick: () => void }) {
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return
      onTick()
    }
    const timer = window.setInterval(tick, 20000)
    document.addEventListener("visibilitychange", tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", tick)
    }
  }, [onTick])

  return null
}

export { CasaAvailabilityRefresh }