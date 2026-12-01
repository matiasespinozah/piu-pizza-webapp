import { cn } from "cn"

const bulbColors = ["red", "orange", "blue", "white", "green"] as const

type BulbColor = (typeof bulbColors)[number]

/** Alturas en % del alto de la tira: anclaje del cable y fondo de cada guirnalda. */
const anchorY = 8
const sagY = 34

function cablePath(count: number) {
  const step = 1000 / count
  const control = 2 * sagY - anchorY
  let d = `M 0 ${anchorY}`
  for (let index = 0; index < count; index += 1) {
    const x0 = index * step
    d += ` Q ${x0 + step / 2} ${control} ${x0 + step} ${anchorY}`
  }
  return d
}

function stringBulbs(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    left: ((index + 0.5) / count) * 100,
    color: bulbColors[index % bulbColors.length],
    tilt: ((index * 7) % 5) - 2,
    delay: ((index * 0.37) % 2.4).toFixed(2),
  }))
}

const mobileCount = 9
const desktopCount = 18

function C9Bulb({ color }: { color: BulbColor }) {
  return (
    <svg viewBox="0 0 20 46" className="block h-full w-auto overflow-visible" role="presentation">
      <ellipse cx="10" cy="31" rx="15" ry="17" fill={`url(#c9-glow-${color})`} className="carta-c9-glow" />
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
        d="M 6.6 18 C 5.6 22.5 6 28 7.6 32.5"
        stroke="white"
        strokeOpacity="0.7"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
      <ellipse cx="7.4" cy="18.6" rx="0.9" ry="1.3" fill="white" fillOpacity="0.9" />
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
            <stop offset="0%" stopColor={glowColor[color]} stopOpacity="0.9" />
            <stop offset="45%" stopColor={glowColor[color]} stopOpacity="0.35" />
            <stop offset="100%" stopColor={glowColor[color]} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
    </svg>
  )
}

function LightString({ count, className }: { count: number; className?: string }) {
  const bulbs = stringBulbs(count)
  return (
    <div className={cn("absolute inset-0", className)}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <path d={cablePath(count)} fill="none" stroke="#0c2a17" strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
        <path
          d={cablePath(count)}
          fill="none"
          stroke="#3d7a52"
          strokeOpacity="0.55"
          strokeWidth="0.9"
          strokeDasharray="5 4"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {bulbs.map((bulb) => (
        <span
          key={bulb.id}
          className="carta-c9 absolute h-[2.35rem] origin-top sm:h-[2.85rem]"
          style={{
            left: `${bulb.left}%`,
            top: `calc(${sagY}% - 3px)`,
            transform: `translateX(-50%) rotate(${bulb.tilt}deg)`,
            animationDelay: `${bulb.delay}s`,
          }}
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
        <LightString count={mobileCount} className="sm:hidden" />
        <LightString count={desktopCount} className="hidden sm:block" />
      </div>
    </div>
  )
}

export { CartaFestiveLights }
