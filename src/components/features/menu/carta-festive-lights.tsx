import { cn } from "cn"

const bulbColors = ["red", "orange", "blue", "white", "green"] as const

type BulbColor = (typeof bulbColors)[number]

/** Tramo de cable entre dos ganchos, en unidades del viewBox (1000 × 100). */
type Segment = { x0: number; y0: number; x1: number; y1: number; sag: number; bulbs: readonly number[] }

/** Ganchos a distancias irregulares y guirnaldas de distinta caída, como colgadas a mano. */
const desktopSegments: readonly Segment[] = [
  { x0: -10, y0: 9, x1: 92, y1: 6, sag: 22, bulbs: [0.38, 0.74] },
  { x0: 92, y0: 6, x1: 215, y1: 10, sag: 29, bulbs: [0.3, 0.62, 0.86] },
  { x0: 215, y0: 10, x1: 300, y1: 7, sag: 19, bulbs: [0.5] },
  { x0: 300, y0: 7, x1: 432, y1: 8, sag: 30, bulbs: [0.24, 0.55, 0.82] },
  { x0: 432, y0: 8, x1: 520, y1: 6, sag: 20, bulbs: [0.42, 0.8] },
  { x0: 520, y0: 6, x1: 648, y1: 11, sag: 27, bulbs: [0.28, 0.6, 0.88] },
  { x0: 648, y0: 11, x1: 735, y1: 7, sag: 19, bulbs: [0.55] },
  { x0: 735, y0: 7, x1: 860, y1: 9, sag: 30, bulbs: [0.22, 0.52, 0.8] },
  { x0: 860, y0: 9, x1: 945, y1: 6, sag: 21, bulbs: [0.4, 0.78] },
  { x0: 945, y0: 6, x1: 1010, y1: 9, sag: 17, bulbs: [0.6] },
]

const mobileSegments: readonly Segment[] = [
  { x0: -20, y0: 9, x1: 170, y1: 6, sag: 24, bulbs: [0.36, 0.76] },
  { x0: 170, y0: 6, x1: 395, y1: 10, sag: 32, bulbs: [0.3, 0.68] },
  { x0: 395, y0: 10, x1: 560, y1: 7, sag: 22, bulbs: [0.52] },
  { x0: 560, y0: 7, x1: 800, y1: 9, sag: 32, bulbs: [0.26, 0.6, 0.88] },
  { x0: 800, y0: 9, x1: 1020, y1: 6, sag: 24, bulbs: [0.4, 0.8] },
]

/** Bézier cuadrática cuyo punto medio cae `sag` unidades bajo la recta entre ganchos. */
function control(segment: Segment) {
  const midY = (segment.y0 + segment.y1) / 2
  return { x: (segment.x0 + segment.x1) / 2, y: midY + 2 * segment.sag }
}

function pointAt(segment: Segment, t: number) {
  const c = control(segment)
  const u = 1 - t
  return {
    x: u * u * segment.x0 + 2 * u * t * c.x + t * t * segment.x1,
    y: u * u * segment.y0 + 2 * u * t * c.y + t * t * segment.y1,
    slope: 2 * u * (c.y - segment.y0) + 2 * t * (segment.y1 - c.y),
  }
}

function cablePath(segments: readonly Segment[]) {
  return segments
    .map((segment, index) => {
      const c = control(segment)
      const start = index === 0 ? `M ${segment.x0} ${segment.y0} ` : ""
      return `${start}Q ${c.x} ${c.y} ${segment.x1} ${segment.y1}`
    })
    .join(" ")
}

const blinkPatterns = ["a", "b", "c"] as const

function stringBulbs(segments: readonly Segment[]) {
  let index = 0
  return segments.flatMap((segment) =>
    segment.bulbs.map((t) => {
      const point = pointAt(segment, t)
      const jitter = ((index * 37) % 9) - 4
      // El cable baja hacia el fondo de la guirnalda y luego sube: la bombilla se inclina hacia afuera.
      const tilt = Math.max(-26, Math.min(26, point.slope * 0.4)) + jitter
      const bulb = {
        id: index,
        left: point.x / 10,
        top: point.y,
        tilt: tilt.toFixed(1),
        color: bulbColors[index % bulbColors.length],
        pattern: blinkPatterns[(index * 2) % blinkPatterns.length],
        duration: (1.3 + ((index * 53) % 11) * 0.13).toFixed(2),
        delay: (-((index * 0.61) % 2.7)).toFixed(2),
      }
      index += 1
      return bulb
    }),
  )
}

function C9Bulb({ color }: { color: BulbColor }) {
  return (
    <svg viewBox="0 0 20 46" className="block h-full w-auto overflow-visible" role="presentation">
      <ellipse cx="10" cy="31" rx="17" ry="19" fill={`url(#c9-glow-${color})`} className="carta-c9-glow" />
      <g>
        <path d="M 7.4 0.6 C 7.4 -1 12.6 -1 12.6 0.6 L 12.6 3 L 7.4 3 Z" fill="#123d24" />
        <rect x="4.2" y="2.4" width="11.6" height="12.2" rx="2.2" fill="url(#c9-socket)" />
        <path
          d="M 6.6 4 V 13.2 M 8.8 4 V 13.2 M 11.2 4 V 13.2 M 13.4 4 V 13.2"
          stroke="#0a2615"
          strokeOpacity="0.55"
          strokeWidth="0.7"
        />
        <rect x="3.6" y="13.2" width="12.8" height="2" rx="1" fill="#0d311c" />
        <path
          d="M 4.4 15.2 C 2.4 22 3.6 33 10 45 C 16.4 33 17.6 22 15.6 15.2 Z"
          fill={`url(#c9-glass-${color})`}
        />
        <path
          d="M 4.4 15.2 C 2.4 22 3.6 33 10 45 C 16.4 33 17.6 22 15.6 15.2 Z"
          fill="#140c08"
          className="carta-c9-shade"
        />
        <path
          d="M 6.6 18 C 5.6 22.5 6 28 7.6 32.5"
          stroke="white"
          strokeOpacity="0.7"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="7.4" cy="18.6" rx="0.9" ry="1.3" fill="white" fillOpacity="0.9" />
      </g>
    </svg>
  )
}

const glassStops: Record<BulbColor, [string, string, string]> = {
  red: ["#ff9b8f", "#e3201b", "#8f0d0b"],
  orange: ["#ffd29a", "#ff7a12", "#b9450a"],
  blue: ["#a9c8ff", "#1f4fd8", "#0d2577"],
  white: ["#ffffff", "#f3f1ea", "#c9c5b8"],
  green: ["#9bf0b3", "#14a248", "#075c27"],
}

const glowColor: Record<BulbColor, string> = {
  red: "#ff3b2f",
  orange: "#ff8a1f",
  blue: "#4d7dff",
  white: "#fff6d8",
  green: "#2fe070",
}

function LightDefs() {
  return (
    <svg aria-hidden className="absolute size-0" focusable="false">
      <defs>
        <linearGradient id="c9-socket" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="#0b2b18" />
          <stop offset="35%" stopColor="#2e6b43" />
          <stop offset="55%" stopColor="#1d5233" />
          <stop offset="100%" stopColor="#0a2414" />
        </linearGradient>
        {bulbColors.map((color) => (
          <radialGradient key={`glass-${color}`} id={`c9-glass-${color}`} cx="0.36" cy="0.32" r="0.8">
            <stop offset="0%" stopColor={glassStops[color][0]} />
            <stop offset="45%" stopColor={glassStops[color][1]} />
            <stop offset="100%" stopColor={glassStops[color][2]} />
          </radialGradient>
        ))}
        {bulbColors.map((color) => (
          <radialGradient key={`glow-${color}`} id={`c9-glow-${color}`}>
            <stop offset="0%" stopColor={glowColor[color]} stopOpacity="0.95" />
            <stop offset="45%" stopColor={glowColor[color]} stopOpacity="0.4" />
            <stop offset="100%" stopColor={glowColor[color]} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
    </svg>
  )
}

function LightString({ segments, className }: { segments: readonly Segment[]; className?: string }) {
  const bulbs = stringBulbs(segments)
  const path = cablePath(segments)
  return (
    <div className={cn("absolute inset-0", className)}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <path d={path} fill="none" stroke="#0c2a17" strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
        <path
          d={path}
          fill="none"
          stroke="#3d7a52"
          strokeOpacity="0.55"
          strokeWidth="0.9"
          strokeDasharray="5 4"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {segments.slice(1).map((segment) => (
        <span
          key={segment.x0}
          className="absolute h-2 w-1.5 -translate-x-1/2 rounded-[2px] bg-[#0a2414] shadow-[0_1px_0_rgba(255,255,255,0.12)]"
          style={{ left: `${segment.x0 / 10}%`, top: `calc(${segment.y0}% - 5px)` }}
        />
      ))}
      {bulbs.map((bulb) => (
        <span
          key={bulb.id}
          className={`carta-c9 carta-c9-blink-${bulb.pattern} absolute h-[2.35rem] origin-top sm:h-[2.85rem]`}
          style={
            {
              left: `${bulb.left}%`,
              top: `calc(${bulb.top}% - 3px)`,
              transform: `translateX(-50%) rotate(${bulb.tilt}deg)`,
              "--c9-duration": `${bulb.duration}s`,
              "--c9-delay": `${bulb.delay}s`,
            } as React.CSSProperties
          }
        >
          <C9Bulb color={bulb.color} />
        </span>
      ))}
    </div>
  )
}

/** Guirnalda de bombillas C9 colgando bajo el header en `/carta`. */
function CartaFestiveLights() {
  return (
    <div
      className="carta-festive-hang pointer-events-none fixed inset-x-0 z-[38] top-[calc(env(safe-area-inset-top)+4rem)] h-[3.6rem] sm:h-[4.4rem]"
      aria-hidden
    >
      <LightDefs />
      <div className="relative mx-auto h-full w-full max-w-[1440px]">
        <LightString segments={mobileSegments} className="sm:hidden" />
        <LightString segments={desktopSegments} className="hidden sm:block" />
      </div>
    </div>
  )
}

export { CartaFestiveLights }
