const bulbCount = 20

const bulbColors = ["red", "orange", "blue", "white", "green"] as const

const span = 1000
const wireY0 = 8
const wireYMid = 40
const wireY1 = 8

function wirePoint(t: number) {
  const x = span * t
  const y = (1 - t) * (1 - t) * wireY0 + 2 * (1 - t) * t * wireYMid + t * t * wireY1
  return { x, y }
}

const bulbs = Array.from({ length: bulbCount }, (_, index) => {
  const t = index / (bulbCount - 1)
  const point = wirePoint(t)
  return {
    id: index,
    ...point,
    color: bulbColors[index % bulbColors.length],
    delay: (index % 7) * 0.19 + (index % 3) * 0.08,
  }
})

/** Luces C9 colgando con cable curvo, justo debajo del header en `/carta`. */
function CartaFestiveLights() {
  return (
    <div
      className="carta-festive-hang pointer-events-none fixed inset-x-0 z-[38] top-[calc(env(safe-area-inset-top)+4rem)]"
      aria-hidden
    >
      <svg
        viewBox={`0 0 ${span} 72`}
        className="mx-auto h-[3.35rem] w-full max-w-[1440px] sm:h-[4.1rem]"
        preserveAspectRatio="none"
        role="presentation"
      >
        <defs>
          <linearGradient id="c9-red" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#ff8a7a" />
            <stop offset="50%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#b91c1c" />
          </linearGradient>
          <linearGradient id="c9-orange" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#ffb86a" />
            <stop offset="50%" stopColor="#fb923c" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
          <linearGradient id="c9-blue" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#93c5fd" />
            <stop offset="50%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
          <linearGradient id="c9-white" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="50%" stopColor="#fafaf4" />
            <stop offset="100%" stopColor="#e4e4d8" />
          </linearGradient>
          <linearGradient id="c9-green" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#86efac" />
            <stop offset="50%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#15803d" />
          </linearGradient>
        </defs>

        <path
          d={`M 0 ${wireY0} C ${span * 0.22} ${wireYMid + 4} ${span * 0.78} ${wireYMid + 4} ${span} ${wireY1}`}
          className="carta-festive-cable"
          fill="none"
          strokeWidth="4"
        />

        {bulbs.map((bulb) => (
          <g
            key={bulb.id}
            className={`carta-c9-lamp carta-c9-${bulb.color}`}
            transform={`translate(${bulb.x} ${bulb.y})`}
            style={{ animationDelay: `${bulb.delay}s` }}
          >
            <rect x="-4.5" y="0" width="9" height="6.2" rx="1.2" className="carta-c9-socket" />
            <path
              d="M -5.4 6.2 C -5.4 20 0 28.5 0 28.5 C 0 28.5 5.4 20 5.4 6.2 Z"
              className="carta-c9-glass"
            />
            <ellipse cx="-1.8" cy="16" rx="1.6" ry="4.2" className="carta-c9-shine" />
          </g>
        ))}
      </svg>
    </div>
  )
}

export { CartaFestiveLights }