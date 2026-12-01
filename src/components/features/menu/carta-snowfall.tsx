"use client"

import * as React from "react"

const flakeCount = 42

type Flake = {
  id: number
  left: string
  size: number
  duration: number
  drift: number
  delay: number
  opacity: number
}

function buildFlakes() {
  return Array.from({ length: flakeCount }, (_, index): Flake => {
    const left = (index * 37 + 5) % 100
    return {
      id: index,
      left: `${left}%`,
      size: 4 + (index % 4),
      duration: 11 + (index % 7) * 1.8,
      drift: 7 + (index % 4) * 2,
      delay: -(index % 14) * 1.1,
      opacity: 0.38 + (index % 5) * 0.08,
    }
  })
}

/** Nieve cayendo sobre la carta; liviana y sin bloquear interacción. */
function CartaSnowfall() {
  const flakes = React.useMemo(() => buildFlakes(), [])

  return (
    <div className="carta-snow-layer fixed inset-0 z-[35] overflow-hidden" aria-hidden>
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="carta-snowflake motion-reduce:hidden"
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            animationDuration: `${flake.duration}s, ${flake.drift}s`,
            animationDelay: `${flake.delay}s, ${flake.delay * 0.55}s`,
          }}
        />
      ))}
    </div>
  )
}

export { CartaSnowfall }